import styles from "./WinterNav.module.css";

/* Add to the logo link so the hat is placed against it. */
export const winterNavHost = styles.host;

/* Santa hat perched on top of the logo mark, its fur brim just resting on the mark's top edge. */
export function WinterLogoHat() {
  return (
    <svg className={styles.hat} viewBox="0 0 44 34" aria-hidden="true" focusable="false">
      <path className={styles.hatRed} d="M6 24C8 12 16 4 27 4C33 4 38 8 39.5 15C37.5 13 34.5 12.4 32 13C33.6 16.6 34.4 20.4 34.4 24Z" />
      <path className={styles.hatShade} d="M27 4C31 8 33 14 34.4 24H30C29.6 16 28.6 9 27 4Z" />
      <rect className={styles.hatFur} x={3} y={21.6} width={34} height={8.4} rx={4.2} />
      <circle className={styles.hatFur} cx={39.4} cy={15.6} r={4.2} />
    </svg>
  );
}
