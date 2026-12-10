export const Placeholder = {
  COURSE: "https://cdn.testkart.in/placeholders/course.jpg",
  // TEST is also the Product JSON-LD image fallback on the test series detail page.
  TEST: "https://cdn.testkart.in/placeholders/test.jpg",
  LIVE: "https://cdn.testkart.in/placeholders/live.png",
  // NOTE is the share-image (og/twitter) and Product JSON-LD image fallback on
  // the study notes detail page and the thumbnail fallback for study notes listed on the bundle
  // details page (components/BundleDetailsView). Note cards show the teacher's own
  // thumbnail when there is one (added on the Individual plan and above) and a drawn
  // cover otherwise, so do not wire this into the cards.
  NOTE: "https://cdn.testkart.in/placeholders/notes.png",
  // BUNDLE is the fallback wherever a bundle shows an image: cards, the detail
  // page hero and its share image, and teacher dashboard rows.
  BUNDLE: "https://cdn.testkart.in/placeholders/bundle.png",
} as const;