import React from 'react';
import { ArrowRight, Loader, ShoppingCart } from 'lucide-react';
import { Button } from './Button';
import styles from './PurchaseButtons.module.css';

interface PurchaseButtonsProps {
  /** "Add to Cart", "Go to Cart" or "Update Cart", from useItemCartActions. */
  cartLabel: string;
  isAdding: boolean;
  onAdd: () => void;
  isBuying: boolean;
  onBuy: () => void;
}

/** The buy buttons of a paid course, test series, study note or bundle page. */
export const PurchaseButtons: React.FC<PurchaseButtonsProps> = ({ cartLabel, isAdding, onAdd, isBuying, onBuy }) => {
  const isBusy = isAdding || isBuying;

  return (
    <div className={styles.buttons}>
      <Button size="lg" className={`${styles.button} ${styles.ink}`} onClick={onAdd} disabled={isBusy}>
        <ShoppingCart size={18} aria-hidden="true" />
        {cartLabel}
      </Button>
      <Button size="lg" variant="outline" className={`${styles.button} ${styles.plain}`} onClick={onBuy} disabled={isBusy}>
        {isBuying ? (
          <Loader size={20} className={styles.spinner} aria-label="Processing" />
        ) : (
          <>
            Buy Now
            <ArrowRight size={20} aria-hidden="true" />
          </>
        )}
      </Button>
    </div>
  );
};