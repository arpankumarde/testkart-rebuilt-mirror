import { sql } from "kysely";
import { db } from "./db";
import { currentAffairsServer } from "./currentAffairsServer";
import { currentAffairsMeta, type ArchiveType } from "./currentAffairsMeta";
import { digestTitle } from "./currentAffairsSeo";
import type { CurrentAffairsContentType, CurrentAffairsLanguage } from "./schema";
import type { OutputType as HubOutput, PublicDigestCard } from "../endpoints/current-affairs/hub_GET.schema";
import type { InputType as ListInput, OutputType as ListOutput, PublicListType } from "../endpoints/current-affairs/list_GET.schema";
import type {
  OutputType as DetailOutput,
  PublicDigestDetail,
  PublicRelatedArticle,
} from "../endpoints/current-affairs/details_GET.schema";
import type { InputType as StoriesInput, OutputType as StoriesOutput } from "../endpoints/current-affairs/stories_GET.schema";

/*
 * Public reads for the Current Affairs pages, shared by the /_api/current-affairs/* endpoints and
 * the SSR prefetches (a prefetch cannot call the app's own endpoints). Every query is limited to
 * status "published"; drafts, scheduled and archived posts never leave the server here.
 */

const PAGE_SIZE = 12;
const STORY_PAGE_SIZE = 15;
const STORY_SUMMARY_CHARS = 220;
const RELATED_ARTICLES = 4;
const DAILY_LIST = 7;
const LATEST_LIST = 10;
const EDITORIALS = 3;

const TYPE_FILTERS: Record<Exclude<PublicListType, "quiz">, CurrentAffairsContentType> = {
  daily: "daily_digest",
  editorials: "editorial_analysis",
  weekly: "weekly_digest",
  monthly: "monthly_digest",
};

type Filters = {
  contentType?: CurrentAffairsContentType;
  withQuiz?: boolean;
  topicSlug?: string;
  examSlug?: string;
  language?: CurrentAffairsLanguage;
  search?: string;
};

function cardQuery(filters: Filters) {
  let query = db
    .selectFrom("currentAffairsPosts as p")
    .leftJoin("admins as a", "a.id", "p.authorId")
    .leftJoin("currentAffairsQuizzes as q", "q.postId", "p.id")
    .where("p.status", "=", "published");
  if (filters.contentType) query = query.where("p.contentType", "=", filters.contentType);
  if (filters.language) query = query.where("p.language", "=", filters.language);
  // One listing entry per day even if a second language edition exists.
  if ((filters.contentType === "daily_digest" || filters.withQuiz) && !filters.language) {
    query = query.where(sql<boolean>`(p.content_type <> 'daily_digest' OR p.id = (SELECT p2.id FROM current_affairs_posts p2
      WHERE p2.status='published' AND p2.content_type='daily_digest' AND p2.digest_date IS NOT DISTINCT FROM p.digest_date
      ${filters.withQuiz ? sql`AND EXISTS (SELECT 1 FROM current_affairs_quizzes q2 JOIN current_affairs_quiz_questions qq2 ON qq2.quiz_id=q2.id WHERE q2.post_id=p2.id)` : sql``}
      ORDER BY (p2.language='en') DESC,p2.published_at DESC,p2.id DESC LIMIT 1))`);
  }
  // The admin publishes quizzes with their parent post; historical is_published flags are not used.
  if (filters.withQuiz) query = query.where(sql<boolean>`EXISTS (SELECT 1 FROM current_affairs_quiz_questions qq WHERE qq.quiz_id=q.id)`);
  if (filters.search?.trim()) {
    const pattern = `%${filters.search.trim()}%`;
    query = query.where(sql<boolean>`(p.title ILIKE ${pattern} OR p.slug ILIKE ${pattern} OR p.summary ILIKE ${pattern}
      OR concat('Current Affairs Mock Test ',to_char(p.digest_date,'FMDD FMMonth YYYY')) ILIKE ${pattern}
      OR p.digest_date::text ILIKE ${pattern})`);
  }
  for (const [kind, slug] of [
    ["topic", filters.topicSlug],
    ["exam", filters.examSlug],
  ] as const) {
    if (!slug) continue;
    query = query.where((eb) =>
      eb.exists(
        eb
          .selectFrom("currentAffairsTagLinks as l")
          .innerJoin("currentAffairsTags as t", "t.id", "l.tagId")
          .select("l.id")
          .where((eb) => filters.contentType === "daily_digest" && !filters.language
            ? eb.or([eb("l.postId","=",eb.ref("p.id")),sql<boolean>`l.post_id IN (SELECT p3.id FROM current_affairs_posts p3 WHERE p3.status='published' AND p3.content_type='daily_digest' AND p3.digest_date=p.digest_date)`])
            : eb("l.postId","=",eb.ref("p.id")))
          .where("t.kind", "=", kind)
          .where("t.slug", "=", slug)
      )
    );
  }
  return query;
}

async function selectCards(filters: Filters, limit: number, offset = 0): Promise<PublicDigestCard[]> {
  const rows = await cardQuery(filters)
    .select([
      "p.id",
      "p.title",
      "p.slug",
      "p.contentType",
      "p.language",
      "p.summary",
      "p.coverImageUrl",
      "p.coverImageAlt",
      "p.publishedAt",
      "p.readingTimeMinutes",
      "a.fullName as authorName",
      sql<number | null>`nullif((SELECT count(*)::int FROM current_affairs_quiz_questions qq
        JOIN current_affairs_quizzes cq ON cq.id=qq.quiz_id JOIN current_affairs_posts cp ON cp.id=cq.post_id
        WHERE cp.status='published' AND (cp.id=p.id OR (p.content_type='daily_digest' AND cp.content_type='daily_digest' AND cp.digest_date=p.digest_date))),0)`.as("quizQuestionCount"),
      sql<string | null>`to_char(p.digest_date, 'YYYY-MM-DD')`.as("digestDate"),
      sql<number>`(select count(*)::int from current_affairs_items i where i.post_id = p.id OR
        (p.content_type='daily_digest' AND i.post_id IN (SELECT p2.id FROM current_affairs_posts p2
          WHERE p2.status='published' AND p2.content_type='daily_digest' AND p2.digest_date=p.digest_date)))`.as("itemCount"),
      sql<string | null>`coalesce(
        nullif(p.cover_image_url, ''),
        nullif(p.og_image_url, ''),
        (select i.image_url from current_affairs_items i
          where i.post_id = p.id and coalesce(i.image_url, '') <> ''
          order by i.position, i.id limit 1)
      )`.as("thumbnailUrl"),
    ])
    // Newest period first; posts without a period sort by publish time.
    .orderBy(sql`coalesce(p.digest_date, (p.published_at at time zone 'Asia/Kolkata')::date)`, "desc")
    .orderBy("p.publishedAt", "desc")
    .orderBy("p.id", "desc")
    .limit(limit)
    .offset(offset)
    .execute();

  if (rows.length === 0) return [];
  const tags = await db
    .selectFrom("currentAffairsTagLinks as l")
    .innerJoin("currentAffairsTags as t", "t.id", "l.tagId")
    .select(["l.postId", "t.kind", "t.name", "t.slug", "t.examId", "t.sortOrder"])
    .distinct()
    .where("l.postId", "in", rows.map((r) => r.id))
    .where("l.itemId", "is", null)
    .where("l.questionId", "is", null)
    .execute();

  return rows.map((row) => ({
    ...row,
    title: digestTitle(row),
    tags: tags
      .filter((t) => t.postId === row.id)
      .sort((x, y) => x.sortOrder - y.sortOrder)
      .map(({ kind, name, slug, examId }) => ({ kind, name, slug, examId })),
  }));
}

async function fetchHub(language?: CurrentAffairsLanguage): Promise<HubOutput> {
  await currentAffairsServer.promoteDue();
  const [daily, latest, editorials, weekly, monthly, dailyQuiz, anyQuiz, topics] = await Promise.all([
    selectCards({ contentType: "daily_digest", language }, DAILY_LIST + 1),
    selectCards({ language }, LATEST_LIST),
    selectCards({ contentType: "editorial_analysis", language }, EDITORIALS),
    selectCards({ contentType: "weekly_digest", language }, 1),
    selectCards({ contentType: "monthly_digest", language }, 1),
    selectCards({ contentType: "daily_digest", withQuiz: true, language }, 1),
    selectCards({ withQuiz: true, language }, 1),
    db
      .selectFrom("currentAffairsTags")
      .select(["name", "slug"])
      .where("kind", "=", "topic")
      .orderBy("sortOrder")
      .orderBy("name")
      .execute(),
  ]);
  return {
    latestDaily: daily[0] ?? null,
    daily: daily.slice(1),
    latest,
    editorials,
    weekly: weekly[0] ?? null,
    monthly: monthly[0] ?? null,
    quiz: dailyQuiz[0] ?? anyQuiz[0] ?? null,
    topics,
  };
}

async function fetchList(input: ListInput): Promise<ListOutput> {
  await currentAffairsServer.promoteDue();
  const page = input.page ?? 1;
  const limit = input.limit ?? PAGE_SIZE;
  const filters: Filters = {
    contentType: input.type && input.type !== "quiz" ? TYPE_FILTERS[input.type] : undefined,
    withQuiz: input.type === "quiz",
    topicSlug: input.topic,
    examSlug: input.exam,
    language: input.lang,
    search: input.search,
  };
  const [countRow, rows, names] = await Promise.all([
    cardQuery(filters).select((eb) => eb.fn.countAll<string>().as("total")).executeTakeFirst(),
    selectCards(filters, limit, (page - 1) * limit),
    input.topic || input.exam
      ? db
          .selectFrom("currentAffairsTags")
          .select(["kind", "slug", "name"])
          .where((eb) =>
            eb.or([
              eb.and([eb("kind", "=", "topic"), eb("slug", "=", input.topic ?? "")]),
              eb.and([eb("kind", "=", "exam"), eb("slug", "=", input.exam ?? "")]),
            ])
          )
          .execute()
      : Promise.resolve([]),
  ]);
  const total = Number(countRow?.total ?? 0);
  return {
    rows,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    topicName: names.find((n) => n.kind === "topic")?.name ?? null,
    examName: names.find((n) => n.kind === "exam")?.name ?? null,
  };
}

const shorten = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")}...`);

/** Other published digests, never alternate editions of the same daily URL. */
async function relatedRoundups(post: { id: number; contentType: CurrentAffairsContentType; language: CurrentAffairsLanguage; digestDate?: string | null }): Promise<PublicRelatedArticle[]> {
  if (!["daily_digest", "weekly_digest", "monthly_digest"].includes(post.contentType)) return [];
  const cards = await selectCards({ contentType: post.contentType, language: post.contentType === "daily_digest" ? undefined : post.language }, RELATED_ARTICLES + 1);
  return cards
    .filter((card) => card.id !== post.id && (post.contentType !== "daily_digest" || card.digestDate !== post.digestDate))
    .slice(0, RELATED_ARTICLES)
    .map((card) => ({
      id: card.id,
      title: card.title,
      href: currentAffairsMeta.canonicalPath(card),
      imageUrl: card.thumbnailUrl,
      dateLabel: card.digestDate ? currentAffairsMeta.periodLabel(card.contentType, card.digestDate) : "",
    }));
}

/** A published post in its public shape, with the path it lives at and live related posts only. */
async function publicDetail(id: number): Promise<DetailOutput | null> {
  const detail = await currentAffairsServer.loadDetail(id);
  if (!detail || detail.status !== "published") return null;

  const relatedIds = detail.related.map((r) => r.id);
  const live = relatedIds.length
    ? await db
        .selectFrom("currentAffairsPosts")
        .select(["id", "contentType", "slug", sql<string | null>`to_char(digest_date, 'YYYY-MM-DD')`.as("digestDate")])
        .where("id", "in", relatedIds)
        .where("status", "=", "published")
        .execute()
    : [];
  const livePaths = new Map(live.map((r) => [r.id, currentAffairsMeta.canonicalPath(r)]));

  const { createdByName: _c, updatedByName: _u, previousSlugs: _p, firstPublishedAt: _f, archivedAt: _a, createdAt: _cr, ...rest } = detail;
  const post: PublicDigestDetail = {
    ...rest,
    title: digestTitle(rest),
    quiz: detail.quiz && detail.quiz.questions.length > 0 ? detail.quiz : null,
    related: detail.related
      .filter((r) => livePaths.has(r.id))
      .map(({ id, title, slug }) => ({ id, title, slug, path: livePaths.get(id)! })),
  };
  return {
    post,
    canonicalPath: currentAffairsMeta.canonicalPath(detail),
    archive: currentAffairsMeta.archiveOf(detail.contentType),
    digest: null,
    relatedArticles: await relatedRoundups(detail),
  };
}

/**
 * A published post by its slug, current or retired, for the old /current-affairs/{slug} URLs; the
 * result carries the path the post now lives at so the page can redirect. Null when nothing matches.
 */
async function fetchDetail(slug: string): Promise<DetailOutput | null> {
  await currentAffairsServer.promoteDue();
  const match = await db
    .selectFrom("currentAffairsPosts")
    .select(["id","contentType",sql<string|null>`to_char(digest_date,'YYYY-MM-DD')`.as("digestDate")])
    .where("status", "=", "published")
    .where((eb) => eb.or([eb("slug", "=", slug), sql<boolean>`previous_slugs @> ARRAY[${slug}]::text[]`]))
    .orderBy(sql`slug = ${slug}`, "desc")
    .executeTakeFirst();
  if (!match) return fetchStory(slug);
  if (match.contentType==="daily_digest" && match.digestDate) return fetchDetailByPeriod("daily",match.digestDate);
  return publicDetail(match.id);
}

/**
 * The published digest for a period URL such as daily/2026-10-23, or the older weekly/2026-w43 and
 * monthly/2023-08. The URL carries no language, so the English edition answers when both exist.
 */
async function fetchDetailByPeriod(type: ArchiveType, segment: string): Promise<DetailOutput | null> {
  const digestDate = currentAffairsMeta.periodFromSegment(type, segment);
  if (!digestDate) return null;
  await currentAffairsServer.promoteDue();
  const matches = await db
    .selectFrom("currentAffairsPosts")
    .select(["id"])
    .where("status", "=", "published")
    .where("contentType", "=", currentAffairsMeta.ARCHIVE_CONTENT_TYPE[type])
    .where(sql<boolean>`digest_date = ${digestDate}::date`)
    .orderBy(sql`language = 'en'`, "desc")
    .orderBy("publishedAt", "desc")
    .orderBy("id","desc")
    .execute();
  if (!matches.length) return null;
  if(type!=="daily")return publicDetail(matches[0].id);
  const editions=(await Promise.all(matches.map(m=>publicDetail(m.id)))).filter((d):d is DetailOutput=>!!d);
  const primary=editions[0];
  if(!primary)return null;
  if(editions.length===1)return primary;
  // Keep a single canonical page and include every published item for the date.
  const posts=editions.map(e=>e.post);
  const quizzes=posts.flatMap(p=>p.quiz?[p.quiz]:[]);
  const quiz=quizzes.length ? {...quizzes[0],questions:quizzes.flatMap(q=>q.questions),questionCount:quizzes.reduce((n,q)=>n+q.questions.length,0)} : null;
  return {...primary,post:{...primary.post,
    items:posts.flatMap(p=>p.items),
    atAGlance:posts.flatMap(p=>p.atAGlance),
    body:posts.map(p=>p.body).filter(Boolean).join("\n"),
    sources:posts.flatMap(p=>p.sources),corrections:posts.flatMap(p=>p.corrections),
    quiz,readingTimeIsManual:false,readingTimeMinutes:posts.reduce((n,p)=>n+p.readingTimeMinutes,0),
    updatedAt:new Date(Math.max(...posts.map(p=>new Date(p.updatedAt).getTime()))),
  }};
}

/** The news items of published daily digests; old slugs are kept for redirects. */
function storyQuery() {
  return db
    .selectFrom("currentAffairsItems as i")
    .innerJoin("currentAffairsPosts as p", "p.id", "i.postId")
    .where("p.status", "=", "published")
    .where("p.contentType", "=", "daily_digest");
}

const storySlugColumn = sql<string>`coalesce(i.slug, i.anchor_slug)`;
const digestDayColumn = sql<string | null>`to_char(p.digest_date, 'YYYY-MM-DD')`;
const storyNewestFirst = sql`coalesce(p.digest_date, (p.published_at at time zone 'Asia/Kolkata')::date)`;

/**
 * Resolve retired individual story URLs to the complete daily digest.
 */
async function fetchStory(slug: string): Promise<DetailOutput | null> {
  const match = await storyQuery()
    .select(["i.id", "i.postId",digestDayColumn.as("digestDate")])
    .where((eb) => eb.or([eb("i.slug", "=", slug), eb("i.anchorSlug", "=", slug)]))
    .orderBy(sql`coalesce(i.slug = ${slug}, false)`, "desc")
    .orderBy(storyNewestFirst, "desc")
    .executeTakeFirst();
  if(!match)return null;
  const digest=match.digestDate?await fetchDetailByPeriod("daily",match.digestDate):await publicDetail(match.postId);
  if(!digest)return null;
  const index=digest.post.items.findIndex(row=>row.key===`item-${match.id}`);
  const anchor=currentAffairsMeta.itemAnchors(digest.post.items.map(row=>row.headline))[index];
  return {...digest,redirectHash:anchor?`#${encodeURIComponent(anchor)}`:undefined};
}

/**
 * Whatever /current-affairs/{type}/{slug} names: a period URL, a retired daily story, or a post by its slug.
 * The result's canonicalPath tells the page when the URL is an older one to redirect from.
 */
async function fetchArchiveDetail(type: ArchiveType, slug: string): Promise<DetailOutput | null> {
  if (currentAffairsMeta.periodFromSegment(type, slug)) return fetchDetailByPeriod(type, slug);
  if (type === "daily") {
    await currentAffairsServer.promoteDue();
    const story = await fetchStory(slug);
    if (story) return story;
  }
  return fetchDetail(slug);
}

/** Every canonical digest path once. Individual story URLs must not appear in the sitemap. */
async function fetchSitemapEntries(): Promise<{ path: string; updatedAt: Date }[]> {
  const rows = await db
      .selectFrom("currentAffairsPosts")
      .select(["contentType", "slug", "updatedAt", sql<string | null>`to_char(digest_date, 'YYYY-MM-DD')`.as("digestDate")])
      .where("status", "=", "published")
      .orderBy("updatedAt", "desc")
      .execute();
  const seen = new Set<string>();
  return rows.map((row) => ({ path: currentAffairsMeta.canonicalPath(row), updatedAt: row.updatedAt })).filter((entry) => {
    if (seen.has(entry.path)) return false;
    seen.add(entry.path);
    return true;
  });
}

/**
 * Backward-compatible feed of daily items. All item links now go to the consolidated date page.
 */
async function fetchDailyStories(input: StoriesInput): Promise<StoriesOutput> {
  await currentAffairsServer.promoteDue();
  const page = input.page ?? 1;
  let base = storyQuery();
  if (input.lang) base = base.where("p.language", "=", input.lang);
  if (input.topic) {
    const topic = input.topic;
    base = base.where((eb) =>
      eb.exists(
        eb
          .selectFrom("currentAffairsTagLinks as l")
          .innerJoin("currentAffairsTags as t", "t.id", "l.tagId")
          .select("l.id")
          .whereRef("l.itemId", "=", "i.id")
          .where("t.kind", "=", "topic")
          .where("t.slug", "=", topic)
      )
    );
  }

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<string>().as("total")).executeTakeFirst(),
    base
      .select([
        "i.id",
        "i.headline",
        "i.whyInNews",
        "i.keyPoints",
        "i.imageUrl",
        "p.title as digestTitle",
        "p.language",
        "p.publishedAt",
        storySlugColumn.as("storySlug"),
        sql<string | null>`coalesce(nullif(p.cover_image_url, ''), nullif(p.og_image_url, ''))`.as("digestImageUrl"),
        digestDayColumn.as("digestDate"),
      ])
      .orderBy(storyNewestFirst, "desc")
      .orderBy("p.publishedAt", "desc")
      .orderBy("p.id", "desc")
      .orderBy("i.position", "asc")
      .limit(STORY_PAGE_SIZE)
      .offset((page - 1) * STORY_PAGE_SIZE)
      .execute(),
  ]);

  const tags = rows.length
    ? await db
        .selectFrom("currentAffairsTagLinks as l")
        .innerJoin("currentAffairsTags as t", "t.id", "l.tagId")
        .select(["l.itemId", "t.name", "t.slug", "t.sortOrder"])
        .where("l.itemId", "in", rows.map((r) => r.id))
        .where("t.kind", "=", "topic")
        .orderBy("t.sortOrder")
        .execute()
    : [];

  const total = Number(countRow?.total ?? 0);
  return {
    rows: rows.map((row) => {
      const plain = row.whyInNews.trim() || currentAffairsMeta.stripHtml(row.keyPoints);
      return {
        id: row.id,
        headline: row.headline,
        summary: shorten(plain, STORY_SUMMARY_CHARS),
        thumbnailUrl: row.imageUrl || row.digestImageUrl || null,
        digestTitle: row.digestTitle,
        digestDate: row.digestDate,
        publishedAt: row.publishedAt,
        language: row.language,
        href: row.digestDate ? `${currentAffairsMeta.archivePath("daily")}/${row.digestDate}` : currentAffairsMeta.archivePath("daily"),
        tags: tags.filter((t) => t.itemId === row.id).map(({ name, slug }) => ({ name, slug })),
      };
    }),
    total,
    totalPages: Math.max(1, Math.ceil(total / STORY_PAGE_SIZE)),
  };
}

export const currentAffairsPublicServer = {
  fetchHub,
  fetchList,
  fetchDetail,
  fetchArchiveDetail,
  fetchSitemapEntries,
  fetchDailyStories,
};