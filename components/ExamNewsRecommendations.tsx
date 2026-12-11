import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, ClipboardCheck, MonitorPlay } from "lucide-react";
import { examNewsRecommendationsKey, getExamNewsRecommendations, type RecommendedProduct } from "../endpoints/exam-news/recommendations_GET.schema";
import styles from "./ExamNewsRecommendations.module.css";

const kindInfo = {
  course: { label: "Course", Icon: MonitorPlay },
  test: { label: "Mock tests", Icon: ClipboardCheck },
  notes: { label: "Study notes", Icon: BookOpen },
};

function Product({ product }: { product: RecommendedProduct }) {
  const [failed, setFailed] = React.useState(false);
  const { label, Icon } = kindInfo[product.kind];
  return <li className={styles.item} data-kind={product.kind}>
    <Link to={product.href} className={styles.card}>
      <div className={styles.top}>
        {product.thumbnailUrl && !failed ? <img src={product.thumbnailUrl} alt="" className={styles.thumbnail} loading="lazy" onError={() => setFailed(true)} /> : <span className={styles.placeholder} aria-hidden="true"><Icon size={22}/></span>}
        <span className={styles.kind}>{label}</span>
      </div>
      <h3 className={styles.title} title={product.title}>{product.title}</h3>
      <span className={styles.teacher}>{product.teacherName}</span>
      <span className={styles.footer}>
        <span className={styles.price}>{product.price.originalPriceLabel && <s>{product.price.originalPriceLabel}</s>}<strong>{product.price.priceLabel}</strong></span>
        <span className={styles.arrow}><ArrowRight size={15} aria-hidden="true"/></span>
      </span>
    </Link>
  </li>;
}

export function ExamNewsRecommendations({ exam }: { exam: { name: string; slug: string } }) {
  const { data } = useQuery({ queryKey: examNewsRecommendationsKey(exam.slug), queryFn: () => getExamNewsRecommendations({ exam: exam.slug }), staleTime: 5 * 60 * 1000 });
  if (!data || data.exam !== exam.slug || data.products.length === 0) return null;
  return <section className={styles.section} aria-labelledby="en-recommendations" data-exam-recommendations={exam.slug}>
    <header className={styles.header}>
      <h2 id="en-recommendations">Prepare for {exam.name}</h2>
      <Link className={styles.viewAll} to={`/exams/${exam.slug}`}>Explore <ArrowRight size={13} aria-hidden="true" /></Link>
    </header>
    <ul className={styles.grid}>{data.products.map(product => <Product key={`${product.kind}-${product.id}`} product={product}/>)}</ul>
  </section>;
}