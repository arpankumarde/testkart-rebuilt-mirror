import { AskTestkartAI } from "../components/AskTestkartAI";
import { SEOHead } from "../components/SEOHead";
import { TeachHero } from "../components/TeachHero";
import { TeachingReasons } from "../components/TeachingReasons";
import { TeachStats } from "../components/TeachStats";
import { TeachWhatYouCanSell } from "../components/TeachWhatYouCanSell";
import { HowToBegin } from "../components/HowToBegin";
import { InstructorTestimonial } from "../components/InstructorTestimonial";
import { InstructorSupport } from "../components/InstructorSupport";
import { TeachFAQ } from "../components/TeachFAQ";
import { TeachFinalCTA } from "../components/TeachFinalCTA";
import styles from "./teach.module.css";

export default function TeachPage() {
  return (
    <div className={styles.page}>
      <SEOHead
        title="Teach Online on Testkart: For Educators"
        description="Explore Testkart's teaching marketplace for educators. Create courses, mock tests, test series and study notes for students across India."
      />
      <TeachHero />
      <TeachingReasons />
      <TeachStats />
      <TeachWhatYouCanSell />
      <HowToBegin />
      <InstructorTestimonial />
      <InstructorSupport />
      <AskTestkartAI page="/teach" />
      <TeachFAQ />
      <TeachFinalCTA />
    </div>
  );
}
