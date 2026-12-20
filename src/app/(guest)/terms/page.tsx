import type { Metadata } from 'next'
import Link from 'next/link'
import { CONTACT_URL, LegalPage } from '#/components/LegalPage'

export const metadata: Metadata = { title: 'Terms' }

export default function TermsPage() {
  return (
    <LegalPage title="Terms" updated="December 20, 2026">
      <p>
        These terms apply when you use CoCalendar. By creating an account you
        agree to them. How your data is handled is in the{' '}
        <Link href="/privacy">privacy policy</Link>.
      </p>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>CoCalendar is free to use.</li>
          <li>
            Use your own email and keep your password to yourself. You are
            responsible for what is done with your account.
          </li>
          <li>One account is for one person.</li>
        </ul>
      </section>

      <section>
        <h2>What you put in</h2>
        <p>
          Your schedule entries, groups and events stay yours. You let
          CoCalendar store them and show them to the members of your groups as
          the privacy policy describes. Put in only what you have the right to
          share.
        </p>
      </section>

      <section>
        <h2>Groups</h2>
        <p>
          The owner and admins of a group decide who is in it. Anyone with a
          valid invite link can join, so share links only with people you mean
          to invite. A group&apos;s events are visible to all its members.
        </p>
      </section>

      <section>
        <h2>Fair use</h2>
        <p>Do not use CoCalendar to:</p>
        <ul>
          <li>break the law or harass anyone;</li>
          <li>get into accounts or groups that are not yours;</li>
          <li>
            overload, scrape or disrupt the service, or get around its limits.
          </li>
        </ul>
      </section>

      <section>
        <h2>Connected calendars</h2>
        <p>
          Connecting Google or Microsoft is optional and also subject to their
          terms. You can disconnect at any time in Settings.
        </p>
      </section>

      <section>
        <h2>No guarantee</h2>
        <p>
          CoCalendar is provided as it is. It shows who is free from the
          schedules and calendars it has, which can be out of date, so check
          important times with the people involved. The service may change,
          pause or stop. To the extent the law allows, CoCalendar is not
          responsible for missed or double-booked meetings or for losses that
          come from using it.
        </p>
      </section>

      <section>
        <h2>Ending</h2>
        <p>
          You can delete your account at any time in Settings. An account that
          breaks these terms may be suspended or removed.
        </p>
      </section>

      <section>
        <h2>Changes and questions</h2>
        <p>
          If these terms change, the date at the top changes with them. For
          questions,{' '}
          <a href={CONTACT_URL}>
            open an issue on CoCalendar&apos;s project page
          </a>
          .
        </p>
      </section>
    </LegalPage>
  )
}
