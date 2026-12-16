import { Link } from 'react-router-dom';
import { Box } from '../components/ui';

// Plain starter text. Edit these to suit Build V8 before launch.

export function About() {
  return (
    <Box title="About Build V8">
      <p>Build V8 is a community software library with a look borrowed from the glossy web of 2007 to 2010.</p>
      <p>Every program here is a direct download: you click the button and the file downloads. No download managers, no bundled toolbars, no waiting rooms.</p>
      <p>Every upload is checked by a human before it goes public, and every file shows its SHA-256 checksum, so you can check that what you downloaded is exactly what was uploaded.</p>
      <p>Groups let developers and fans build a home for their projects: share files, invite collaborators and run their own discussion boards.</p>
    </Box>
  );
}

export function Rules() {
  return (
    <Box title="House Rules">
      <h3>What you can upload</h3>
      <ul>
        <li>Software you made yourself.</li>
        <li>Software whose licence allows redistribution (most open-source licences, and freeware that says so).</li>
        <li>Allowed file types: .exe, .msi, .zip, .7z, .rar, .dmg, .pkg, .AppImage, .deb, .rpm, .apk and .tar.gz.</li>
      </ul>
      <h3>What's not allowed</h3>
      <ul>
        <li>Malware, adware, spyware, or anything that installs things the user didn't ask for.</li>
        <li>Cracked, pirated or "keygen" software, or anything you don't have the right to share.</li>
        <li>Fake or broken files, misleading names, or spam.</li>
        <li>Harassment or abuse in comments, groups or discussions.</li>
      </ul>
      <h3>How moderation works</h3>
      <p>New uploads stay hidden until an admin approves them. Anyone logged in can report a file from its page. Breaking the rules can get your files removed and your account closed.</p>
      <p>If you own the rights to something here and want it removed, see <Link to="/report">Report a File</Link>.</p>
    </Box>
  );
}

export function ReportInfo() {
  return (
    <Box title="Report a File">
      <p>To report a specific file, open its page and click <b>Report it</b> in the "Your Rating" box. You'll need to be logged in.</p>
      <p><b>Copyright owners:</b> if your software is here without your permission, use the report button and choose "Copyright", or contact us (see <Link to="/contact">Contact</Link>) with a link to the file, proof that you own it, and your contact details. We'll remove it promptly.</p>
    </Box>
  );
}

export function Contact() {
  return (
    <Box title="Contact">
      <p>Questions, ideas or problems? Get in touch at: <b>[add your contact email here]</b></p>
    </Box>
  );
}

export function Privacy() {
  return (
    <Box title="Privacy">
      <p className="notice warn">This is starter text. Have it checked before launch, especially if you have users in the UK or EU (GDPR).</p>
      <p>We store the details you give us when you sign up (username, email address and password, which is stored securely by our provider, Supabase), plus anything you post: uploads, comments, ratings, groups and discussions.</p>
      <p>Your email address is never shown publicly. We don't sell your data or show third-party ads.</p>
      <p>You can ask us to delete your account and data at any time via the <Link to="/contact">contact page</Link>.</p>
    </Box>
  );
}

export function NotFound() {
  return (
    <Box title="404: Page Not Found">
      <p>Whoops! That page has gone missing. <Link to="/">Back to the home page</Link>.</p>
    </Box>
  );
}
