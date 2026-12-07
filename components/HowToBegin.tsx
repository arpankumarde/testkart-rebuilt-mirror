import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs";
import styles from "./HowToBegin.module.css";

const STEPS = [
  {
    id: "plan",
    label: "Plan your content",
    paragraphs: [
      "Start with what you know best. Choose a subject, define your audience, and plan the learning experience you want to create.",
    ],
    image: "https://cdn.testkart.in/marketing/site/how-to-begin-1-307aafb1.webp",
  },
  {
    id: "create",
    label: "Create your test",
    paragraphs: [
      "Build a full test series for an exam or a single practice set. Add your questions and answers, set the timing, and choose how each test is structured. The way you teach is up to you.",
    ],
    image: "https://cdn.testkart.in/marketing/site/how-to-begin-2-6d3461d5.webp",
  },
  {
    id: "publish",
    label: "Publish on Testkart",
    paragraphs: [
      "Set your price and publish. When students buy, your earnings collect in your wallet and you withdraw them to your bank.",
    ],
    image: "https://cdn.testkart.in/marketing/site/how-to-begin-3-ac882b86.webp",
  },
];

/** The "How we help you" copy is the same under every tab. */
const HELP_TEXT =
  "We provide the tools and resources you need to organize your content, create assessments, and build a valuable learning experience.";

/** /teach: three-step walkthrough as centred underline tabs over a text + illustration panel. */
export const HowToBegin = () => (
  <section className={styles.section} aria-labelledby="how-to-begin-title">
    <h2 id="how-to-begin-title" className={styles.title}>
      How to begin
    </h2>
    <Tabs defaultValue={STEPS[0].id} className={styles.tabs}>
      <TabsList className={styles.list} aria-label="Steps to start teaching">
        {STEPS.map((step) => (
          <TabsTrigger key={step.id} value={step.id} className={styles.trigger}>
            {step.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {STEPS.map((step) => (
        <TabsContent key={step.id} value={step.id} className={styles.panel}>
          <div className={styles.copy}>
            {step.paragraphs.map((paragraph) => (
              <p key={paragraph} className={styles.text}>
                {paragraph}
              </p>
            ))}
            <h3 className={styles.helpTitle}>How we help you</h3>
            <p className={styles.text}>{HELP_TEXT}</p>
          </div>
          <img
            src={step.image}
            alt="Teacher dashboard on Testkart for creating tests"
            width={768}
            height={1024}
            loading="lazy"
            decoding="async"
            className={styles.art}
          />
        </TabsContent>
      ))}
    </Tabs>
  </section>
);