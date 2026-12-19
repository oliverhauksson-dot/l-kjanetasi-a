/* Only in the iPhone app (see app/README.md). The website never loads this file.
   It is the first script on every page of the app (_includes/head-end.html puts it there when the app is built).
   window.JURTU_APP is the one thing the site's own code asks to know it runs inside the app:
   - the leaderboard server is asked at https://pocketarcade.net (the app's pages are files on the phone);
   - shared links point at https://jurtu.com, never at the app's own files;
   - no offline worker (sw.js), no "newer version" check, no "Add to home screen" button, no web ads.
   The look of the app (css/in-app.css) hangs on the in-app class on <html>. */
window.JURTU_APP = true;
document.documentElement.classList.add('in-app');
