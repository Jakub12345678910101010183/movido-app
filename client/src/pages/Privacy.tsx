import { Link } from "wouter";
import LegalPage, { Section } from "@/components/LegalPage";
import { PROVIDER, mailto } from "@/lib/provider";

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="12 December 2026">
      <Section title="1. Who we are">
        <p>
          MOViDO is dispatch software provided by <strong>{PROVIDER.business}</strong>, a business run by
          {" "}{PROVIDER.owner} as a {PROVIDER.status}, based in {PROVIDER.location}
          {" "}(<a className="text-primary hover:underline" href={PROVIDER.website} target="_blank" rel="noopener noreferrer">{PROVIDER.websiteLabel}</a>).
          In this policy "we" and "us" means {PROVIDER.business}.
          Contact for privacy questions: <a className="text-primary hover:underline" href={mailto("Privacy question")}>{PROVIDER.email}</a>.
        </p>
      </Section>

      <Section title="2. Our role">
        <ul>
          <li>
            <strong>For your account and billing</strong> (the people who sign up and the company that subscribes)
            we decide how the data is used and act as <strong>controller</strong>.
          </li>
          <li>
            <strong>For the operational data you put into MOViDO</strong> (your drivers, vehicles, jobs, your
            customers' names and addresses, proof of delivery, documents and driver locations), your company is the
            controller and we process it on your behalf as <strong>processor</strong>, only to provide the service.
            A data processing agreement is available on request.
          </li>
        </ul>
      </Section>

      <Section title="3. What we collect">
        <ul>
          <li><strong>Accounts:</strong> name, email address, password (stored hashed by our authentication provider), role, last sign-in time.</li>
          <li><strong>Company:</strong> company name, contact email, phone and address you enter, plan and trial dates, Stripe customer reference.</li>
          <li><strong>Drivers:</strong> name, email, phone, licence details and hours you record, assigned vehicle and status.</li>
          <li>
            <strong>Driver location:</strong> drivers use MOViDO in their phone's web browser at movidologistics.uk/driver; no
            app needs to be installed. When a driver turns on location sharing on the driver screen, their phone's
            GPS position (latitude, longitude, accuracy, speed, heading and time) is sent while that screen is open. We keep the
            latest position and a position history, and use them for the dispatch map, to record arrival and departure at
            pickups, stops and deliveries, and for the customer tracking link while that job is in progress. Sharing can be
            turned off at any time and stops when the screen is closed or the phone is locked.
          </li>
          <li>
            <strong>Photos from the driver screen:</strong> the driver screen uses the phone's camera, or an existing photo
            the driver chooses, for proof of delivery, vehicle checks (including photos of defects), incidents and fuel
            receipts, only when the driver takes or picks a photo. It does not access the microphone or contacts.
          </li>
          <li>
            <strong>Native driver apps (coming soon):</strong> MOViDO Driver apps for Android and iPhone are in development
            and are not yet available. When they launch, this policy will be updated before they collect any data. We
            expect them to share location while a job is in progress, including when the app is in the background, only
            after asking the driver for permission and while showing a notification, and to use a push notification token
            so the office can send job updates.
          </li>
          <li><strong>Vehicle checks:</strong> the daily walkaround checklist results, defects found with notes and photos, the driver who signed off the check, the vehicle, the odometer reading and the date and time.</li>
          <li><strong>Vehicles:</strong> fleet number, registration, make, model, dimensions, weight, fuel level, mileage and maintenance records.</li>
          <li><strong>Jobs and customers:</strong> customer name and phone, pickup, stop and delivery addresses and coordinates, times, status and notes.</li>
          <li><strong>Proof of delivery:</strong> photo, the recipient's signature and name, and delivery time.</li>
          <li><strong>Documents:</strong> images you scan and the text recognised from them. Text recognition runs in your browser; the image and text are then stored in your company's private storage.</li>
          <li><strong>Incidents, fuel logs and messages</strong> between dispatch and drivers.</li>
          <li><strong>Technical data:</strong> IP address, browser type and request logs kept by our hosting and database providers for security and troubleshooting.</li>
        </ul>
        <p>We do not use advertising or third-party analytics trackers. The "Analytics" section of the app only summarises your own company's records.</p>
      </Section>

      <Section title="4. Customer tracking links">
        <p>
          Each job has a private link with a long random code. Anyone who has the link can see the job reference, customer
          name, delivery address, status and ETA, the vehicle, the driver's first name and, only while the job is in
          progress, the driver's position. Driver phone numbers and email addresses are never shown. Share the link only
          with the person receiving the delivery.
        </p>
      </Section>

      <Section title="5. Why we use it (lawful bases)">
        <ul>
          <li>To provide the service you subscribe to (contract).</li>
          <li>To take payment and keep financial records (contract and legal obligation).</li>
          <li>To keep the service secure and fix problems (legitimate interests).</li>
          <li>
            Driver location and other operational data are processed on your company's instructions. Your company is
            responsible for having a lawful basis and for telling its drivers how location sharing is used.
          </li>
        </ul>
      </Section>

      <Section title="6. Who we share it with">
        <p>We use these service providers, who process data for us under their own terms:</p>
        <ul>
          <li><strong>Supabase</strong>: database, sign-in and file storage (hosted in London, eu-west-2).</li>
          <li><strong>Vercel</strong>: hosting of the website and app.</li>
          <li><strong>Stripe</strong>: subscription payments. Card details go directly to Stripe; we never see or store them.</li>
          <li><strong>TomTom</strong>: maps, traffic, address lookup and truck routing. Addresses and coordinates of stops are sent to TomTom to calculate routes.</li>
          <li><strong>Resend</strong>: sending driver invitation emails.</li>
          <li><strong>Google Fonts</strong>, <strong>cdnjs (Cloudflare)</strong>, <strong>jsDelivr</strong> and <strong>tessdata.projectnaptha.com</strong>: fonts, the text recognition library and its language data are downloaded by your browser from these services, which receive your IP address. Your scanned images are not sent to them.</li>
          <li><strong>Expo push service</strong>: only once the native driver apps launch, and only for drivers who turn notifications on.</li>
        </ul>
        <p>
          Some providers may process data outside the UK, mainly in the European Economic Area and the United States. Where they do, we rely on the safeguards UK law allows: UK adequacy regulations (including the UK Extension to the EU and US Data Privacy Framework, where the provider is certified) or the UK International Data Transfer Addendum to the providers' standard contractual clauses.
          We do not sell personal data.
        </p>
      </Section>

      <Section title="7. How long we keep it">
        <p>
          Account and operational data are kept while your company's subscription or trial is active.
          Driver location history, jobs and proof of delivery are kept for as long as your company's subscription or trial
          is active, unless your company asks us to delete them sooner. After a subscription ends, your company's data is
          kept so you can return or export it, and is deleted within 30 days of your written request. Billing records are
          kept for six years, as UK tax law requires.
        </p>
        <p>
          In the app, jobs that carry proof of delivery cannot be deleted, drivers with job history are kept, and scanned
          documents can be deleted by your dispatchers. To have your company's data deleted, contact us (section 10).
        </p>
      </Section>

      <Section title="8. Cookies and local storage">
        <p>
          MOViDO does not set advertising or analytics cookies. Your browser's local storage keeps your sign-in session
          (so you stay signed in), your display preferences (distance unit, map layers) and, on the driver screen, whether
          location sharing was switched on. These are strictly necessary for the app to work or remember your choices, and
          you can clear them in your browser at any time.
        </p>
      </Section>

      <Section title="9. Security">
        <p>
          Each company's data is separated at the database level, files (proof of delivery, documents) are private and
          opened with short-lived links, connections are encrypted (HTTPS) and staff access is limited to what their role
          needs.
        </p>
      </Section>

      <Section title="10. Your rights">
        <p>
          Under UK data protection law you can ask for access to, correction or deletion of your personal data, ask us to
          restrict or stop processing, and ask for a copy in a portable format. If your data was entered by an employer
          using MOViDO (for example as a driver), please contact that employer first; we will help them respond.
          Contact: <a className="text-primary hover:underline" href={mailto("Data protection request")}>{PROVIDER.email}</a>.
          We aim to respond within one month.
        </p>
        <p>
          You can complain to the Information Commissioner's Office (<a className="text-primary hover:underline" href="https://ico.org.uk" target="_blank" rel="noopener noreferrer">ico.org.uk</a>).
        </p>
      </Section>

      <Section title="11. Changes">
        <p>We will post changes on this page and update the date above. See also our <Link href="/terms" className="text-primary hover:underline">Terms of Service</Link>.</p>
      </Section>
    </LegalPage>
  );
}
