import type { Metadata } from 'next'
import { CONTACT_URL, LegalPage } from '#/components/LegalPage'

export const metadata: Metadata = { title: 'Privacy policy' }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 20, 2026">
      <p>
        CoCalendar helps a group find a time when its members are free and book
        an event then. This page says what CoCalendar keeps, what it reads from
        a Google or Microsoft calendar you connect, and who sees it.
      </p>

      <section>
        <h2>What CoCalendar keeps</h2>
        <ul>
          <li>
            <strong>Your account:</strong> your name, email, time zone and a
            hash of your password. The password itself is never stored.
          </li>
          <li>
            <strong>Your schedule:</strong> the entries you add on My schedule,
            with their titles, days and times.
          </li>
          <li>
            <strong>Groups and events:</strong> the groups you are in, your role
            in each, and the events you create or go to, with their title,
            location, time and who is going.
          </li>
          <li>
            <strong>Connected calendars:</strong> the provider, the id of the
            outside account, the access it granted, and its sign-in token,
            stored encrypted.
          </li>
          <li>
            <strong>Signing in:</strong> for each device you sign in on, the IP
            address and the browser name, so you can end sessions you do not
            recognize. Sign-in attempts are counted by email and IP address to
            slow down password guessing.
          </li>
        </ul>
      </section>

      <section>
        <h2>What CoCalendar reads from Google and Microsoft</h2>
        <p>
          Connecting a calendar is optional. When you connect one, CoCalendar
          reads only the start and end of the times you are busy on your main
          calendar. It never asks for the title, description, place or guests of
          your events.
        </p>
        <p>
          If you turn on &quot;Add events I create to my calendar&quot;,
          CoCalendar asks for one more permission and puts each event you
          organize on that calendar, with its title, location, time and the
          emails of the members going as guests. When you cancel the event in
          CoCalendar, it is removed from that calendar too.
        </p>
        <p>
          The permissions asked are: from Google, <code>calendar.freebusy</code>
          , and <code>calendar.events.owned</code> only if you turn on adding
          events; from Microsoft, <code>Calendars.ReadBasic</code> and{' '}
          <code>offline_access</code>, and <code>Calendars.ReadWrite</code> only
          if you turn on adding events. Both also ask for <code>openid</code>,
          which gives CoCalendar the account id and nothing else.
        </p>
        <p>
          Busy times are kept for 5 minutes to avoid asking again on every page,
          and for up to a day as a stand-in when the provider cannot be reached.
          They are not copied anywhere else.
        </p>
        <p>
          CoCalendar&apos;s use and transfer of information received from Google
          APIs adheres to the{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. Data from Google or
          Microsoft is used only to show when you are busy and to add the events
          you choose. It is not sold, not used for advertising, and not read by
          people, except when you ask for help with your account or the law
          requires it.
        </p>
      </section>

      <section>
        <h2>Who sees what</h2>
        <ul>
          <li>
            Members of a group you are in see your name and email, and when you
            are busy or free. They never see the titles of your schedule entries
            or of your outside events.
          </li>
          <li>
            Events booked in a group are shown in full to that group&apos;s
            members: title, location, time and who is going.
          </li>
        </ul>
      </section>

      <section>
        <h2>Who else handles the data</h2>
        <p>
          CoCalendar runs on Vercel, keeps its database on Turso, and sends
          password reset emails through an email provider. They handle the data
          only to run the service. Google and Microsoft receive what is
          described above when you connect them. CoCalendar shows no ads, uses
          no tracking or analytics scripts, and does not sell or share your data
          with anyone else.
        </p>
      </section>

      <section>
        <h2>Cookies and browser storage</h2>
        <p>
          CoCalendar sets one cookie that keeps you signed in, and a short-lived
          one while you connect a calendar. Your browser&apos;s storage keeps a
          note that you are signed in, so other tabs know. Nothing is used to
          track you.
        </p>
      </section>

      <section>
        <h2>How long it is kept</h2>
        <ul>
          <li>Your account and schedule: until you delete them.</li>
          <li>
            A connected calendar&apos;s token: until you disconnect it or delete
            your account.
          </li>
          <li>
            Ended sign-in sessions: 30 days, then they are deleted. Password
            reset links: until used or expired. Sign-in attempt counts: until
            their hour is over, at most a day.
          </li>
        </ul>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>
            Disconnect a calendar in Settings. Its token and its cached busy
            times are deleted at once. You can also remove CoCalendar&apos;s
            access in your Google account&apos;s security settings or your
            Microsoft account&apos;s app permissions.
          </li>
          <li>
            Delete your account in Settings. Your schedule, connected calendars,
            sessions, memberships and the events you organized are deleted, and
            you are taken off other events.
          </li>
          <li>Sign out of every device in Settings.</li>
        </ul>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          Passwords are stored as bcrypt hashes. Calendar tokens are encrypted
          with a key kept outside the database. Every connection to CoCalendar
          uses HTTPS.
        </p>
      </section>

      <section>
        <h2>Changes and questions</h2>
        <p>
          If this policy changes, the date at the top changes with it. For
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
