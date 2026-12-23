// src/pages/Legal.tsx
// Terms of service, privacy policy and refund policy.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { whatsappLink } from '../lib'
import { useConfig } from '../settings'

const UPDATED = '23 December 2026'
const PHONE = '+234 816 246 5247'

function LegalPage({ title, em, intro, children }: { title: string; em: string; intro: ReactNode; children: ReactNode }) {
  return <section className="legal-page section-pad">
    <div className="container legal-container">
      <span className="eyebrow">LEGAL</span>
      <h1>{title} <em>{em}</em></h1>
      <p className="legal-updated">Last updated {UPDATED}</p>
      <div className="legal-intro">{intro}</div>
      {children}
      <nav className="legal-nav" aria-label="Other policies">
        <Link to="/terms">Terms of service</Link>
        <Link to="/privacy">Privacy policy</Link>
        <Link to="/refunds">Refund policy</Link>
      </nav>
    </div>
  </section>
}

const Contact = () => <a href={whatsappLink('Hello IQ Create. I have a question about your policies.')} target="_blank" rel="noreferrer">WhatsApp on {PHONE}</a>

export function Terms() {
  const { config } = useConfig()
  const s = config.settings
  const rounds = s.revisions_included === 1 ? 'one round' : `${s.revisions_included} rounds`
  return <LegalPage title="Terms of" em="service" intro={<p>These terms cover your use of create.promptiq.com.ng and every film or video you order from IQ Create, a PromptIQ company based in Nigeria ("we", "us"). By creating an account or placing an order you agree to them. Please read them with our <Link to="/privacy">privacy policy</Link> and <Link to="/refunds">refund policy</Link>, which form part of these terms.</p>}>
    <h2>1. Your account</h2>
    <p>You must be at least 18 to create an account and order. Give us accurate details and keep your password private. You are responsible for what happens in your account. Tell us straight away if you think someone else has used it.</p>

    <h2>2. How an order works</h2>
    <p>You send us a script or an idea with your instructions. The website shows an estimate, which is a guide only. We then read what you sent and send a quote with the price in naira, the length of each video and its delivery date. You can change the plan on your project page and see the new price before you pay. An order becomes a contract between us when you pay the quote in full. We don't start production until the payment has cleared.</p>

    <h2>3. Prices and payment</h2>
    <p>Prices are in Nigerian naira and include the post-production described on our site. Payments are handled by Paystack. If you pay with a card issued outside Nigeria, your bank converts the amount and may charge its own fees. The pound and dollar figures we show are a rough guide, not a price. If a quote is clearly wrong because of a mistake on our side, we will tell you, and you can pay the corrected price or cancel for a full refund.</p>

    <h2>4. Scripts may be adapted</h2>
    <p>{s.adaptation_notice} Small changes like these are part of the service and are not a reason for a refund.</p>

    <h2>5. Your materials</h2>
    <p>You keep ownership of the scripts, ideas, recordings, music, images and other material you send us. You give us permission to use them only to make, deliver and support your order. You confirm that you own them or have permission to use them, and that any real person whose name, face or voice appears in your film has agreed to it.</p>
    <p>We won't make, and may cancel an order for, content that is unlawful, sexual content involving anyone under 18, content that shows a real person in a way they haven't agreed to, content that harasses, defames or promotes hatred or violence against people, or content meant to deceive people, such as fake news or scam adverts. If we cancel for one of these reasons before production starts, we refund you in full. If we only find out after production starts, we may keep the part of the price for work already done.</p>

    <h2>6. How we make films</h2>
    <p>We use AI tools to produce shots, voices and music, and our team edits and finishes the film. AI tools have limits, and some refuse certain content. Where a scene can't be made as written, we adapt it as described above. We choose tools whose terms allow the finished film to be used commercially.</p>

    <h2>7. Delivery and changes</h2>
    <p>The dates in your quote are our planned delivery dates. If we expect to miss one, we tell you and give you a new date, and you can cancel videos we haven't delivered under our <Link to="/refunds">refund policy</Link>. Finished films appear on your project page for you to download. {s.revisions_included > 0 ? `${rounds[0].toUpperCase()}${rounds.slice(1)} of changes is included with each order, if you ask within 14 days of delivery.` : 'Changes after delivery are quoted separately.'} Bigger changes, such as a new storyline, a new scene or a different length, are quoted separately. Please download your films and keep your own copies, because we can't promise to store them for ever.</p>

    <h2>8. Who owns the finished film</h2>
    <p>Once you have paid in full, the finished film is yours to publish, share and sell. We keep the rights to our own tools, methods, templates and any general elements that weren't made only for you. We won't show your film in our samples or adverts unless you agree.</p>

    <h2>9. Our responsibility to you</h2>
    <p>We make every film with reasonable care and skill. We are not responsible for losses we couldn't reasonably foresee, for problems caused by material you sent us, or for how you use the film after delivery, including on platforms that have their own rules about AI-made content. As far as the law allows, our total liability for an order is limited to the amount you paid for it. Nothing in these terms takes away rights you have by law as a consumer, including under the Federal Competition and Consumer Protection Act 2018.</p>

    <h2>10. Things outside our control</h2>
    <p>We are not responsible for delays caused by events we can't reasonably control, such as power or internet failures, outages at the services we rely on, strikes or government action. If such an event delays your order by more than 30 days, either of us can cancel the videos not yet delivered, and we refund you for them.</p>

    <h2>11. Closing an account</h2>
    <p>You can ask us to close your account at any time. We may suspend or close an account that breaks these terms. Orders already paid for are handled under the <Link to="/refunds">refund policy</Link>.</p>

    <h2>12. Changes to these terms</h2>
    <p>We may update these terms. The version on this page when you pay is the one that applies to that order. We will tell you about important changes by email or on your dashboard.</p>

    <h2>13. Law and disputes</h2>
    <p>These terms are governed by the laws of the Federal Republic of Nigeria. If something goes wrong, please contact us first and we will try to put it right. If we can't agree, either of us may take the matter to the courts of Nigeria. If you live outside Nigeria, you may also have rights under the consumer laws of your own country.</p>

    <h2>14. Contact</h2>
    <p>Questions about these terms? Message us on <Contact />.</p>
  </LegalPage>
}

export function Privacy() {
  return <LegalPage title="Privacy" em="policy" intro={<p>This policy explains what personal data IQ Create, a PromptIQ company based in Nigeria, collects when you use create.promptiq.com.ng, why we use it, who we share it with and the choices you have. We are the data controller for this data. We follow the Nigeria Data Protection Act 2023 and, for clients in the United Kingdom and the European Union, the UK GDPR and EU GDPR.</p>}>
    <h2>1. What we collect</h2>
    <p><strong>Account details:</strong> your name, email address, WhatsApp number and the country you live in. If you sign in with Google, we receive your name and email address from Google. Your password is stored by our sign-in provider in a scrambled form that we can't read.</p>
    <p><strong>Project content:</strong> the scripts, ideas and instructions you send, and any voice-overs, music or other files you upload. This content may include personal data about you or other people, so please only include what the film needs.</p>
    <p><strong>Payment details:</strong> Paystack handles your card or bank details. We don't see or store your full card number. Paystack sends us the payment reference, amount, date and whether it succeeded.</p>
    <p><strong>Messages:</strong> what you tell us on WhatsApp or by email about your project.</p>
    <p><strong>Technical data:</strong> our hosting and database providers record basic data such as your IP address, browser type and the time of each request, to keep the service secure and working.</p>

    <h2>2. Why we use it</h2>
    <p>We use your data to create and run your account, to read your script and send a quote, to make and deliver your film, to take payment, to answer your questions and to keep the site secure. Our legal grounds are performing our contract with you, our legitimate interest in running and protecting the service, meeting legal duties such as tax and accounting records, and your consent where we ask for it. We only send you marketing messages if you agree, and you can stop them at any time.</p>

    <h2>3. Who we share it with</h2>
    <p>We don't sell your data. We share it only with providers that help us run the service, and only as much as each one needs:</p>
    <ul className="legal-list">
      <li><strong>Supabase:</strong> sign-in, database and file storage. Our project is hosted in the European Union (Ireland).</li>
      <li><strong>Vercel:</strong> hosts the website.</li>
      <li><strong>Paystack:</strong> processes payments.</li>
      <li><strong>Google:</strong> only if you choose to sign in with Google.</li>
      <li><strong>AI production tools:</strong> we send the parts of your script, prompts and reference material needed to generate shots, voices and music for your film.</li>
      <li><strong>WhatsApp (Meta):</strong> if you message us there.</li>
    </ul>
    <p>We may also share data if the law requires it, or to protect our rights or someone's safety.</p>

    <h2>4. Sending data abroad</h2>
    <p>Some of these providers store or process data outside Nigeria, for example in the European Union and the United States. When that happens we rely on the safeguards the law allows, such as the provider's data processing terms and standard contractual clauses.</p>

    <h2>5. How long we keep it</h2>
    <p>We keep your account and projects while your account is open, so you can see your quotes and download your films. If you ask us to delete your account, we delete your projects and files within 30 days. We keep payment records for six years, because Nigerian tax and company law requires it.</p>

    <h2>6. Your rights</h2>
    <p>You can ask us for a copy of your data, or ask us to correct it, delete it, limit how we use it, send it to another service, or stop using it where we rely on legitimate interests. Where we rely on consent, you can withdraw it at any time. We reply within 30 days. If you're not happy with our answer, you can complain to the Nigeria Data Protection Commission, to the Information Commissioner's Office in the UK, or to the data protection authority where you live in the EU.</p>

    <h2>7. Cookies and similar storage</h2>
    <p>We don't use advertising or tracking cookies. Your browser stores a small sign-in token so you stay signed in. You can clear it in your browser at any time, which signs you out.</p>

    <h2>8. Security</h2>
    <p>Your data travels over encrypted connections. Each client can only see their own projects and files, and only our team can see the files clients send. No system is completely secure, so if we learn of a breach that puts you at risk, we will tell you and the regulator as the law requires.</p>

    <h2>9. Children</h2>
    <p>Our service is for adults. We don't knowingly collect data from anyone under 18. If you think a child has given us their data, contact us and we will delete it.</p>

    <h2>10. Changes</h2>
    <p>We may update this policy. We will change the date at the top, and tell you about important changes by email or on your dashboard.</p>

    <h2>11. Contact</h2>
    <p>For privacy questions or to use your rights, message us on <Contact />.</p>
  </LegalPage>
}

export function Refunds() {
  return <LegalPage title="Refund" em="policy" intro={<p>You pay for each order in full before we start. This policy explains when you can cancel and what you get back. It doesn't affect your rights under consumer law.</p>}>
    <h2>1. Before production starts</h2>
    <p>If you cancel after paying but before we start work on your order, we refund you in full. Your project page shows "Paid" until production starts, then "In production".</p>

    <h2>2. If we can't make your film</h2>
    <p>If we decide after you pay that we can't produce your script, we refund you in full.</p>

    <h2>3. After production starts</h2>
    <p>You can still cancel. For an order with several videos, we refund the videos we haven't started. If your order had a discount for booking several videos or for giving us notice, we take back the discount you received on the videos already delivered, because that discount depended on the full order. For a single video, we refund the part of the work we haven't done, and we tell you the amount in writing before you decide.</p>

    <h2>4. Late delivery</h2>
    <p>If we tell you a video will miss its delivery date, you can accept the new date or cancel that video for a full refund of its price, as long as we haven't delivered it yet.</p>

    <h2>5. After delivery</h2>
    <p>Once a video is delivered, we don't give refunds for a change of mind or for small differences from your script, which our <Link to="/terms">terms</Link> explain. If something is wrong with the film, tell us within 14 days. We fix it first, using the round of changes included with your order. If we can't fix a real fault, such as a film that won't play or is clearly not what we agreed, we refund that video.</p>

    <h2>6. Orders we cancel</h2>
    <p>If we cancel an order because the content breaks our <Link to="/terms">terms</Link>, we refund in full before production starts. After production starts, we refund the part of the work we haven't done.</p>

    <h2>7. How refunds are paid</h2>
    <p>To cancel or ask for a refund, message us on <Contact /> from the number or email on your account, with your project name. We pay refunds in naira, through Paystack, to the card or account you paid with. We start the refund within 5 working days of agreeing it, and your bank may take up to 10 more working days to show it. If you paid with a foreign card, your bank converts the naira back, so the amount in your currency may differ a little from what you paid. We don't charge a fee for refunds.</p>

    <h2>8. Before you dispute a payment</h2>
    <p>Please contact us before asking your bank to reverse a payment. We can usually sort things out faster, and a bank dispute can freeze the order while it is looked into.</p>
  </LegalPage>
}
