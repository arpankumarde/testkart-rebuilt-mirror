import type { FixedStorePage } from "./storePages";

/*
 * Starting text for the three fixed pages. Placeholders are filled by fillStorePage. The same text is
 * in policy-templates/ in the TeachApp repo, so change both together. It must stay true of how stores
 * work: Digikind collects payments and issues invoices, and the store itself sets two cookies.
 * helpers/storeTracking rewrites two sentences of the privacy policy when the teacher connects trackers,
 * so change those in both files.
 */
export const STORE_PAGE_TEMPLATES: Record<FixedStorePage, string> = {
  terms: `<p>These terms govern your use of [Store name] and the tests, courses, notes and other products sold in it (the "Services"). "We", "us" and "our" mean [Business name]. By creating an account, buying a product or otherwise using the Services, you agree to these terms. If you do not agree, do not use the Services.</p>
<p>How personal data is handled is explained in our privacy policy. Agreeing to these terms is not consent to any processing of your personal data; where the Digital Personal Data Protection Act, 2023 and its Rules ("DPDP law") need your consent, it is asked for separately.</p>

<h2>1. Eligibility and children</h2>
<p>You must be 18 or older to accept these terms yourself. If you are under 18, you may use the Services only with the verifiable consent of your parent or lawful guardian, who accepts these terms on your behalf.</p>

<h2>2. Your account</h2>
<p>The store runs on a platform operated by Digikind Education Private Limited. You sign in with a one-time code sent to your mobile number or email, and the same account works in other stores and apps on that platform. Give accurate information, keep your sign-in codes private, and take responsibility for activity on your account.</p>

<h2>3. Educational content</h2>
<p>Our content is for learning, practice and assessment only. We do not guarantee admission, employment, exam success or any other result.</p>

<h2>4. Purchases and payments</h2>
<ul>
<li>The payment details you give must be accurate and authorised.</li>
<li>Fees are payable in advance unless the product page says otherwise.</li>
<li>Applicable taxes may be charged where the law requires.</li>
<li>Prices may change at any time, but never for a purchase already made.</li>
</ul>
<p>Payments in this store are collected by Digikind Education Private Limited, which also issues the invoice, through its payment providers PayU and Cashfree. You enter your card, UPI or net banking details with the payment provider directly. Purchased content is licensed to you, not sold.</p>

<h2>5. Refunds</h2>
<p>Refunds follow our refund policy in effect on the date of purchase.</p>

<h2>6. Intellectual property and your licence</h2>
<p>The questions, tests, solutions, videos, notes and other content belong to us or our licensors. You get a limited, personal, non-transferable licence to use what you bought for your own study. You must not copy, record, republish, share, resell or commercially use any of it without our written permission.</p>

<h2>7. What you must not do</h2>
<ul>
<li>Share your account or sign-in codes with others.</li>
<li>Get around security measures, or try to reach accounts or systems you are not allowed to.</li>
<li>Use bots, scrapers or other automated tools.</li>
<li>Post unlawful, defamatory, harmful or infringing material.</li>
<li>Use the Services for anything illegal.</li>
</ul>

<h2>8. Your personal data</h2>
<p>When you enrol in or buy one of our products, we can see your name, email address and mobile number and how you use our products. We use them only to deliver and support what you bought, as our privacy policy explains.</p>

<h2>9. Warranties and liability</h2>
<p>The Services are provided "as is" and "as available". To the fullest extent the law allows, we are not liable for indirect or consequential loss, lost data, lost opportunities or educational outcomes, and our total liability is limited to what you paid us in the 12 months before the claim. Nothing here limits rights you have under consumer protection law, DPDP law or any other law that cannot be excluded by agreement.</p>

<h2>10. Suspension and closing your account</h2>
<p>We may suspend access for anyone who breaks these terms or misuses the Services. To close your account, write to the grievance officer below.</p>

<h2>11. Governing law</h2>
<p>These terms are governed by the laws of India. Disputes fall under the exclusive jurisdiction of the courts in [City, State].</p>

<h2>12. Changes</h2>
<p>We may update these terms. The new version is published on this page with the date it was updated.</p>

<h2>13. Grievance officer</h2>
<p>[Grievance officer name]<br>[Business name]<br>Email: [Grievance officer email]<br>Phone: [Grievance officer phone]<br>[Business address]</p>`,

  privacy: `<p>This policy explains how [Business name] ("we") handles personal data in [Store name], under the Digital Personal Data Protection Act, 2023 and its Rules ("DPDP law").</p>

<h2>1. Who to contact</h2>
<p>[Grievance officer name]<br>[Business name]<br>Email: [Grievance officer email]<br>Phone: [Grievance officer phone]<br>[Business address]</p>

<h2>2. What we collect and why</h2>
<ul>
<li><strong>Account details</strong>: name, email address and mobile number, to give you access to what you buy and to support you.</li>
<li><strong>Orders</strong>: products bought, prices, payment status, your state, and the IP address, browser and device the order was placed from, to deliver your purchases, issue invoices and handle refunds.</li>
<li><strong>Learning activity</strong>: tests attempted, answers, scores, ranks and course progress, to show your results and improve our content.</li>
<li><strong>Messages</strong>: what you send us from the contact page, with your name, email address and phone number if you give it, and the IP address it was sent from, to answer you and stop spam.</li>
</ul>

<h2>3. The store platform</h2>
<p>This store runs on a platform operated by Digikind Education Private Limited. It hosts the store, looks after your account, sends sign-in codes and receipts, and collects payments through PayU and Cashfree. Your account is shared across the stores and apps on that platform, and Digikind handles the data it holds under its own privacy policy.</p>

<h2>4. Who we share it with</h2>
<p>We do not sell your personal data. We share it only with the store platform and its service providers so the store can work, and when the law requires it.</p>

<h2>5. Cookies</h2>
<p>The store sets two essential cookies. One keeps you signed in for up to 30 days, or until you sign out. The other lasts one day and holds your screen size and device type, so an order records the device it was placed from. A security check on the sign-in page may set a cookie of its own. The store does not use advertising or analytics trackers.</p>

<h2>6. Children</h2>
<p>If you are under 18, use the store only with the verifiable consent of your parent or lawful guardian.</p>

<h2>7. How long we keep it</h2>
<p>We keep your data while you have products with us, and delete it when you ask unless the law requires us to keep a record, for example for tax.</p>

<h2>8. Your rights</h2>
<p>You can ask for a summary of your data and who it was shared with, have it corrected or erased, withdraw consent, raise a grievance, and nominate someone to use these rights for you. Write to the contact in section 1. If you are not satisfied with our response, you can complain to the Data Protection Board of India.</p>

<h2>9. Changes</h2>
<p>We publish every new version on this page with the date it was updated.</p>`,

  refunds: `<p>This policy explains when you can get your money back for a purchase in [Store name], run by [Business name]. It forms part of our terms of use. Nothing in it takes away any right you have under the Consumer Protection Act, 2019 or any other law that cannot be excluded by agreement.</p>

<h2>1. What this policy covers</h2>
<p>Paid purchases of test series, mock tests, live tests, courses, study notes and bundles in this store. Products you get for free have no payment to refund. Payments are collected by Digikind Education Private Limited, which runs the store platform, through its payment providers PayU and Cashfree.</p>

<h2>2. Our general rule</h2>
<p>Our products are digital. They open as soon as your payment is confirmed, or at the scheduled time for live tests, so a completed purchase is final except in the cases listed in section 3. Before you buy, check the product page for the exam, language, number of tests or lessons, release schedule and validity, and try the free tests where we offer them.</p>

<h2>3. When you can get a refund</h2>
<ul>
<li><strong>Charged but not unlocked.</strong> Money left your account but the order did not complete or the product did not unlock, and it cannot be unlocked within 3 working days of you telling us. If a payment is shown as failed, your bank usually reverses it on its own within 7 working days.</li>
<li><strong>Charged twice.</strong> You were charged more than once for the same order. Every extra payment is refunded.</li>
<li><strong>Nothing usable.</strong> The product has no content you can open, and we cannot fix it within 7 working days of you telling us.</li>
<li><strong>Live test cancelled.</strong> A paid live test is cancelled and not rescheduled. If it is rescheduled and you cannot take it on the new date, tell us before that date.</li>
<li><strong>Advertised content not delivered.</strong> A substantial part of what the product page promised is not made available within 30 days of the date shown. We refund the share of the price for what was not delivered, or the full price if the product cannot be used for its purpose without it.</li>
</ul>
<p>Discounted and bundle purchases are refunded on the same terms, up to the amount you actually paid. A bundle is refunded as one purchase.</p>

<h2>4. When we do not give refunds</h2>
<ul>
<li>You changed your mind, bought the wrong product, or bought something you already had, and the product works as described.</li>
<li>You have opened, attempted, downloaded or otherwise used the content.</li>
<li>You are unhappy with your score, rank or exam result.</li>
<li>The exam you were preparing for is postponed, cancelled or changed by the body that conducts it.</li>
<li>You could not use the product because of your own device, internet connection or schedule.</li>
<li>The validity period of your purchase has ended.</li>
</ul>

<h2>5. Time limit</h2>
<p>Send your request within 30 days of the payment, or within 30 days of the date the problem started if that is later.</p>

<h2>6. How to ask for a refund</h2>
<p>Write to the grievance officer in section 9 from the email address on your account. Include your name, the email address or mobile number you sign in with, the order ID from your orders page, the product, what went wrong, and screenshots if they help. We acknowledge your request within 48 hours and tell you our decision within 7 working days.</p>

<h2>7. How refunds are paid</h2>
<p>Approved refunds go back to the same card, UPI or bank account through the payment provider, usually within 7 to 10 working days, though your bank may take longer. We refund the full amount you paid for the refunded purchase, including taxes. Once a purchase is refunded, your access to that product may end.</p>

<h2>8. Chargebacks and misuse</h2>
<p>Please contact us before raising a dispute with your bank; most problems are fixed faster that way. While a chargeback is open, access to the product it covers may be paused. We may refuse requests we reasonably believe are fraudulent or abusive.</p>

<h2>9. Grievance officer</h2>
<p>[Grievance officer name]<br>[Business name]<br>Email: [Grievance officer email]<br>Phone: [Grievance officer phone]<br>[Business address]</p>
<p>We acknowledge complaints within 48 hours and resolve them within one month. A purchase is governed by the version of this policy in effect on the date you made it.</p>`,
};
