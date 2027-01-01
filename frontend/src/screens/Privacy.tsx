import { TopBar } from '../ui';

export function Privacy() {
  return (
    <div className="stack prose">
      <TopBar title="Privacy" fallback="/" />
      <p>Aajlist is a small to-do app. This page says what it keeps, where, and how to take it back.</p>
      <h2>What is kept</h2>
      <ul>
        <li>Your name, email and time zone.</li>
        <li>Your password, only in a scrambled form that cannot be turned back into the password.</li>
        <li>Your lists, tasks, notes and steps, and when you finished them.</li>
        <li>If you turn on reminders, the address your browser gives us for sending them.</li>
      </ul>
      <h2>What it is used for</h2>
      <p>Only for showing you your tasks and reminding you about them. There are no ads and no tracking, and nothing is sold or shared for marketing.</p>
      <h2>Where it is</h2>
      <p>The site runs on Vercel, the server on Render, and the database on Supabase in Singapore. They store and pass on the data so the app can work. Reminders travel through your browser’s own notification service, such as Apple’s or Google’s.</p>
      <h2>On your device</h2>
      <p>One cookie keeps you logged in. While you are logged in, a copy of your latest tasks is kept on the device so the app opens without a connection. Logging out removes it.</p>
      <h2>Your choices</h2>
      <p>In Profile you can change your name, email and password, download your tasks, and delete your account. Deleting removes everything above from the database straight away. The database provider’s own backups may hold a copy for a short time after that.</p>
    </div>
  );
}
