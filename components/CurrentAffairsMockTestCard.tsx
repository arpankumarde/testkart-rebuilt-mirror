import React from "react";
import { Link } from "react-router-dom";
import { BookOpen, ClipboardList } from "lucide-react";
import { Button } from "./Button";
import { Avatar, AvatarImage, AvatarFallback } from "./Avatar";
import { BRAND_APP_ICON } from "../helpers/brandAssets";
import { quizAttemptPath, quizCardTitle, quizReadPath } from "../helpers/currentAffairsMockTests";
import type { PublicDigestCard } from "../endpoints/current-affairs/hub_GET.schema";
import common from "./HomepageContentSection.module.css";
import styles from "./CurrentAffairsMockTestCard.module.css";

export function CurrentAffairsMockTestCard({ card }: { card: PublicDigestCard }) {
  const [imageFailed, setImageFailed] = React.useState(false);
  const title = quizCardTitle(card);
  const attempt = quizAttemptPath(card);
  return <article className={common.productCard} data-current-affairs-test>
    <div className={common.cardHeader}>
      <div className={styles.publisher}>
        <Avatar className={common.avatar}><AvatarImage src={BRAND_APP_ICON} alt="" /><AvatarFallback>TK</AvatarFallback></Avatar>
        <div className={common.teacherDetails}><span className={common.teacherName}>Testkart</span><span className={common.examLabel}>Current affairs</span></div>
      </div>
    </div>
    <div className={common.cardBody}>
      <Link className={styles.titleLink} to={attempt}><h3 className={common.productTitle}>{title}</h3></Link>
      <Link className={common.thumbnailWrapper} to={attempt} aria-label={`Attempt ${title}`}>
        {card.thumbnailUrl && !imageFailed ? <img className={common.thumbnail} src={card.thumbnailUrl} alt="" loading="lazy" onError={() => setImageFailed(true)} /> : <div className={styles.cover}><ClipboardList size={34} aria-hidden="true"/><span>Current Affairs</span><small>Practice quiz</small></div>}
      </Link>
      <p className={common.productStats}><span className={common.statsText}>{card.quizQuestionCount} questions</span><span className={`${common.priceTag} ${common.priceTagFree}`}>Free</span></p>
      <div className={styles.actions}>
        <Button size="sm" asChild><Link to={attempt}>Attempt test</Link></Button>
        <Button size="sm" variant="outline" asChild><Link to={quizReadPath(card)}><BookOpen size={14} aria-hidden="true"/> Read</Link></Button>
      </div>
    </div>
  </article>;
}