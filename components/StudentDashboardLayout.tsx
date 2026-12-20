import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { StudentSidebar } from './StudentSidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { Button } from './Button';
import { MissingContactInfoDialog } from './MissingContactInfoDialog';
import { AffiliateWelcomeDialog } from './AffiliateWelcomeDialog';
import { LuckyDwarfPeek } from './LuckyDwarfPeek';
import { RequiredBillingStateDialog } from './RequiredBillingStateDialog';
import { useStudentNameRequired } from '../helpers/useStudentNameRequired';
import { useBillingStateRequired } from '../helpers/useBillingStateRequired';
import { useDarkModeObserver } from '../helpers/useDarkModeObserver';
import { getBrandLogo } from '../helpers/brandAssets';
import { BrandFavicons } from '../helpers/BrandFavicons';
import { AskAi } from './AskAi';
import styles from './StudentDashboardLayout.module.css';

export const StudentDashboardLayout: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const isDarkMode = useDarkModeObserver();
  const nameRequired = useStudentNameRequired();
  const billingStateRequired = useBillingStateRequired();
  const isLocked = nameRequired || billingStateRequired;

  const toggleMobileSidebar = () => {
    setIsMobileSidebarOpen(!isMobileSidebarOpen);
  };

  const closeMobileSidebar = () => {
    setIsMobileSidebarOpen(false);
  };

  // tk-student carries the student palette (see the stylesheet); tk-flow gives
  // every Button inside the peach CTA and neutral outline styles.
  return (
    <div className={`${styles.shell} tk-student tk-flow`}>
      {/* The name popup comes from the site-wide StudentNameGate; billing state follows it, and the optional contact steps wait until both are done. */}
      {nameRequired ? null : billingStateRequired ? (
        <RequiredBillingStateDialog />
      ) : (
        <MissingContactInfoDialog />
      )}
      {!isLocked && <AffiliateWelcomeDialog />}
      <BrandFavicons appManifest />
      
      {/* Mobile-only top bar: hamburger left, brand centred, an equal-width
          spacer on the right keeps the brand optically centred. Hidden above
          768px, where the sidebar is always visible. */}
      <header className={styles.mobileHeader}>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleMobileSidebar}
          className={styles.mobileMenuButton}
          aria-label="Open menu"
        >
          <Menu size={22} />
        </Button>
        <Link to="/" className={styles.mobileBrand} aria-label="Testkart home">
          <img src={getBrandLogo(isDarkMode)} alt="Testkart" className={styles.mobileLogo} />
          <span className={styles.mobileChip}>Student</span>
        </Link>
        <span className={styles.mobileHeaderSpacer} aria-hidden="true" />
      </header>

      {/* Backdrop overlay for mobile */}
      {isMobileSidebarOpen && (
        <div 
          className={styles.backdrop} 
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}

      <div className={`${styles.layout} ${className || ''}`}>
        <StudentSidebar 
          isMobileOpen={isMobileSidebarOpen}
          onMobileClose={closeMobileSidebar}
        />
        <main className={styles.mainContent}>
          {isLocked ? null : children}
        </main>
      </div>
      <MobileBottomNav />
      {!isLocked && <LuckyDwarfPeek />}
      {!isLocked && <AskAi />}
    </div>
  );
};