import styles from "./WinterFooterScene.module.css";

const c = (...keys: string[]) => keys.map((k) => styles[k] ?? "").join(" ");

const MOUND = "M0 100C12 91 44 89 74 92C108 88 160 87 220 96V100Z";

/* A lit tree, a snowman in a scarf and a small gift, on a snow drift. */
function LeftScene() {
  return (
    <svg className={`${styles.piece} ${styles.left}`} viewBox="0 0 220 100" focusable="false">
      <rect className={c("f", "trunk")} x={34} y={80} width={10} height={12} />
      <path className={c("f", "pine")} d="M39 8 64 38H53L71 62H58L76 88H2L20 62H7L25 38H14Z" />
      <circle className={c("f", "red", "light")} cx={30} cy={48} r={3.2} />
      <circle className={c("f", "gold", "light", "lightLate")} cx={49} cy={53} r={3.2} />
      <circle className={c("f", "blue", "light")} cx={40} cy={31} r={2.8} />
      <circle className={c("f", "blue", "light", "lightLate")} cx={22} cy={74} r={3.2} />
      <circle className={c("f", "red", "light", "lightLate")} cx={42} cy={77} r={3.2} />
      <circle className={c("f", "gold", "light")} cx={60} cy={75} r={3.2} />
      <path className={c("f", "gold", "star")} d="M39 0l2.6 5.4 5.9.8-4.3 4.1 1 5.8L39 13.4l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" />

      <g className={styles.wobble}>
        <path className={styles.twig} d="M102 61L89 53M93 55.5L90.5 51M122 61L135 53M131 55.5L135.5 57" />
        <circle className={c("f", "snow")} cx={112} cy={82} r={14} />
        <circle className={c("f", "snow")} cx={112} cy={61} r={10.5} />
        <circle className={c("f", "snow")} cx={112} cy={44} r={8} />
        <rect className={c("f", "hat")} x={105} y={26} width={14} height={12} rx={1.2} />
        <rect className={c("f", "hat")} x={101} y={36} width={22} height={3.4} rx={1.7} />
        <rect className={c("f", "red")} x={105} y={32.4} width={14} height={2.6} />
        <circle className={styles.eye} cx={109.2} cy={43} r={1.2} />
        <circle className={styles.eye} cx={114.8} cy={43} r={1.2} />
        <path className={c("f", "carrot")} d="M112 45.4L120 47.3L112 48.8Z" />
        <path className={c("f", "red")} d="M103 51.5Q112 57 121 51.5V55Q112 60.5 103 55Z" />
        <rect className={c("f", "red")} x={115} y={54} width={4.6} height={11} rx={1.2} />
        <circle className={styles.eye} cx={112} cy={61} r={1.4} />
        <circle className={styles.eye} cx={112} cy={67} r={1.4} />
      </g>

      <rect className={c("f", "sage")} x={146} y={76} width={26} height={18} rx={2} />
      <rect className={c("f", "sageLid")} x={144} y={71} width={30} height={7} rx={1.5} />
      <rect className={c("f", "red")} x={156.5} y={71} width={5} height={23} />
      <path className={c("f", "red")} d="M159 71C149 61 145 70 159 71C173 70 169 61 159 71Z" />

      <path className={c("f", "snow", "mound")} d={MOUND} />
    </svg>
  );
}

/* A candy cane, a stack of wrapped gifts and a penguin in a Santa hat. */
function RightScene() {
  return (
    <svg className={`${styles.piece} ${styles.right}`} viewBox="0 0 220 100" focusable="false">
      <path className={styles.caneInk} d="M38 96V56a9 9 0 0 0-18 0v4" />
      <path className={styles.caneBase} d="M38 96V56a9 9 0 0 0-18 0v4" />
      <path className={styles.caneStripe} d="M38 96V56a9 9 0 0 0-18 0v4" />

      <rect className={c("f", "butter")} x={56} y={72} width={30} height={22} rx={2} />
      <rect className={c("f", "butterLid")} x={54} y={67} width={34} height={7} rx={1.5} />
      <rect className={c("f", "red")} x={68} y={67} width={6} height={27} />
      <path className={c("f", "red")} d="M71 67C61 57 57 66 71 67C85 66 81 57 71 67Z" />

      <rect className={c("f", "coral")} x={92} y={52} width={46} height={42} rx={2.5} />
      <rect className={c("f", "coralLid")} x={89} y={45} width={52} height={10} rx={2} />
      <rect className={c("f", "cream")} x={112} y={45} width={6} height={49} />
      <rect className={c("f", "sage")} x={103} y={28} width={24} height={18} rx={2} />
      <rect className={c("f", "sageLid")} x={101} y={24} width={28} height={6} rx={1.4} />
      <rect className={c("f", "red")} x={112.5} y={24} width={5} height={22} />
      <path className={c("f", "red")} d="M115 24C105 14 101 23 115 24C129 23 125 14 115 24Z" />

      <rect className={c("f", "blue")} x={142} y={64} width={28} height={30} rx={2} />
      <rect className={c("f", "blueLid")} x={139} y={59} width={34} height={8} rx={1.6} />
      <rect className={c("f", "gold")} x={153} y={59} width={6} height={35} />

      <g className={styles.wobble}>
        <ellipse className={c("f", "beak")} cx={189} cy={95} rx={5} ry={2.4} />
        <ellipse className={c("f", "beak")} cx={203} cy={95} rx={5} ry={2.4} />
        <path className={c("f", "penguin")} d="M182 78C178 82 177 87 179 89C182 87 183 83 183 79Z" />
        <path className={c("f", "penguin")} d="M210 78C214 82 215 87 213 89C210 87 209 83 209 79Z" />
        <ellipse className={c("f", "penguin")} cx={196} cy={77} rx={15} ry={18} />
        <ellipse className={c("f", "snow")} cx={196} cy={83} rx={10} ry={11.5} />
        <ellipse className={c("f", "snow")} cx={196} cy={68.5} rx={9.5} ry={6.4} />
        <circle className={styles.eye} cx={192.4} cy={67.6} r={1.4} />
        <circle className={styles.eye} cx={199.6} cy={67.6} r={1.4} />
        <circle className={styles.cheek} cx={189.4} cy={71} r={1.6} />
        <circle className={styles.cheek} cx={202.6} cy={71} r={1.6} />
        <path className={c("f", "beak")} d="M193.4 70.4H198.6L196 73.8Z" />
        <path className={c("f", "red")} d="M183 63C185 52 193 46 202 47.6C208 48.6 212 53 214 58.5L205 61Z" />
        <rect className={c("f", "snow")} x={181.5} y={59.6} width={27} height={5} rx={2.5} />
        <circle className={c("f", "snow")} cx={214} cy={58.5} r={3.3} />
      </g>

      <path className={c("f", "snow", "mound")} d={MOUND} />
    </svg>
  );
}

/**
 * Christmas scene standing on the footer's snowy top edge: a lit tree and a
 * snowman on the left, gifts and a penguin on the right. Takes its own band of
 * space above the footer so it never covers page content. Decorative only.
 */
export function WinterFooterScene() {
  return (
    <div className={styles.band} aria-hidden="true">
      <div className={styles.inner}>
        <LeftScene />
        <RightScene />
      </div>
    </div>
  );
}
