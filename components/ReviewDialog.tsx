import React, { useState, useEffect } from 'react';
import { Star, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './Dialog';
import { Button } from './Button';
import { useReviewMutations } from '../helpers/useReviewMutations';
import { useReviewerName } from '../helpers/useReviewerName';
import { ReviewerNameField } from './ReviewerNameField';
import { ReviewCommentHint } from './ReviewCommentHint';
import { isReviewCommentMissing, isReviewCommentRequired } from '../helpers/reviewComment';
import styles from './ReviewDialog.module.css';

interface ReviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  mockTestId?: number;
  digitalProductId?: number;
  courseId?: number;
  productSlug?: string; // Optional slug for digital products to handle cache invalidation
  testPackageTitle: string;
  className?: string;
  initialRating?: number | null;
  initialReviewText?: string | null;
  // Shown right after a test: covers the whole screen on phones and, when a rating exists, asks to reconsider it.
  postTest?: boolean;
}

const RATING_LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

export const ReviewDialog: React.FC<ReviewDialogProps> = ({
  isOpen,
  onClose,
  mockTestId,
  digitalProductId,
  courseId,
  productSlug,
  testPackageTitle,
  className,
  initialRating,
  initialReviewText,
  postTest = false,
}) => {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  
  const isEditMode = !!initialRating && initialRating > 0;

  const { submitReviewMutation } = useReviewMutations({ 
    mockTestId, 
    digitalProductId, 
    courseId,
    slug: productSlug 
  });
  const { needsName, name, setName, nameError, ensureName, isSavingName } = useReviewerName();
  const isBusy = submitReviewMutation.isPending || isSavingName;
  const commentRequired = isReviewCommentRequired(rating);
  const commentMissing = isReviewCommentMissing(rating, reviewText);

  useEffect(() => {
    // Reset or pre-fill state when dialog is closed/reopened
    if (isOpen) {
      setRating(initialRating || 0);
      setHoverRating(0);
      setReviewText(initialReviewText || '');
    } else {
      setTimeout(() => {
        setRating(0);
        setHoverRating(0);
        setReviewText('');
      }, 300); // Delay to allow closing animation
    }
  }, [isOpen, initialRating, initialReviewText]);

  const handleSubmit = async () => {
    if (rating === 0 || commentMissing) {
      return;
    }
    if (!(await ensureName())) return;
    
    const mutationData: { mockTestId?: number; digitalProductId?: number; courseId?: number; rating: number; reviewText?: string } = {
      rating,
      reviewText: reviewText.trim() || undefined,
    };
    
    if (mockTestId) {
      mutationData.mockTestId = mockTestId;
    }
    if (digitalProductId) {
      mutationData.digitalProductId = digitalProductId;
    }
    if (courseId) {
      mutationData.courseId = courseId;
    }
    
    submitReviewMutation.mutate(
      mutationData as any,
      {
        onSuccess: () => {
          onClose();
        },
      }
    );
  };

  const handleClose = () => {
    if (isBusy) return;
    onClose();
  };

  const isDigitalProduct = !!digitalProductId;
  const isCourse = !!courseId;
  const isReconsider = postTest && isEditMode;
  const shownRating = hoverRating || rating;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className={`${styles.dialogContent} ${postTest ? styles.postTest : ''} ${className ?? ''}`}>
        <DialogHeader>
          <DialogTitle>
            {isReconsider
              ? `Changed your mind about "${testPackageTitle}"?`
              : isEditMode
              ? `Edit your review of "${testPackageTitle}"`
              : `How was "${testPackageTitle}"?`}
          </DialogTitle>
          <DialogDescription>
            {isReconsider
              ? `You rated this series ${initialRating} out of 5 earlier. If this test changed how you feel about it, update your rating.`
              : isEditMode
              ? "Update your rating and feedback."
              : isCourse
              ? "You can rate this course at any point, whether or not you have finished it. Your feedback helps other students and the instructor."
              : isDigitalProduct 
              ? "Thank you for your purchase! Your feedback helps other students and the creator."
              : "Thank you for completing the test! Your feedback helps other students and the creator."
            }
          </DialogDescription>
        </DialogHeader>

        <div className={styles.ratingContainer}>
          <div
            className={styles.stars}
            onMouseLeave={() => setHoverRating(0)}
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                className={styles.starButton}
                onClick={() => setRating(star)}
                onMouseEnter={() => setHoverRating(star)}
                aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
              >
                <Star
                  className={`${styles.starIcon} ${
                    shownRating >= star ? styles.filled : ''
                  }`}
                />
              </button>
            ))}
          </div>
          <p className={styles.ratingLabel} aria-live="polite">
            {shownRating > 0 ? RATING_LABELS[shownRating] : 'Tap a star to rate'}
          </p>
        </div>

        <textarea
          className={styles.textarea}
          placeholder={`Tell us more about your experience (${commentRequired ? 'required' : 'optional'})`}
          aria-label="Your comment"
          required={commentRequired}
          value={reviewText}
          onChange={(e) => setReviewText(e.target.value)}
          rows={4}
          maxLength={1000}
          disabled={isBusy}
        />
        <ReviewCommentHint rating={rating} className={styles.commentHint} />

        {needsName && (
          <ReviewerNameField
            className={styles.nameField}
            value={name}
            onChange={setName}
            error={nameError}
            disabled={isBusy}
          />
        )}

        <DialogFooter className={styles.footer}>
          <Button
            variant="secondary"
            onClick={handleClose}
            disabled={isBusy}
          >
            {isReconsider ? 'Keep my rating' : 'Skip'}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={rating === 0 || commentMissing || isBusy}
          >
            {isBusy ? (
              <>
                <Loader2 className={styles.loaderIcon} />
                {isEditMode ? 'Updating...' : 'Submitting...'}
              </>
            ) : (
              isEditMode ? 'Update Review' : 'Submit Review'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};