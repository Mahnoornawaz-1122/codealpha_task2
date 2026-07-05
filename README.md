# MiniSocial — Mini Social Media Platform

A complete mini social media app with user profiles, posts, comments, likes, follow system, and a separate admin panel.

## Tech Stack
- **Backend:** Node.js + Express.js
- **Frontend:** Plain HTML, CSS, JavaScript (no framework)
- **Database:** Lightweight JSON file storage (`data/db.json`) — auto-created on first run. Stores users, posts, comments, likes, and follows.
- **Auth:** Session-based login with hashed passwords (bcryptjs)

## How to Run

```bash
npm install
npm start
```

Then open **http://localhost:3000** in your browser.

## Admin Login
An admin account is automatically created the first time you start the server:

- **Username:** `admin`
- **Password:** `admin123`

Only this seeded account has admin rights. Regular users who register through the sign-up form can **never** become admins — the admin role is not exposed anywhere in the public registration form.

- Admin logs in through the **same** login page, and is automatically redirected to `/admin.html` (a normal user is redirected to `/feed.html`).
- Admin panel lets you: view platform stats, view/delete any user (and all their content), view/delete any post, view/delete any comment.

## Regular User Features
- Register / Login / Logout
- Create posts (text + optional image URL)
- Like / unlike posts
- Comment on posts, delete your own comments
- Delete your own posts
- Follow / unfollow other users
- View "All Posts" feed or "Following" only feed
- Search/browse people
- View any profile (posts, follower/following counts)
- Edit your own profile (bio + avatar image URL)

## Project Structure
```
social-app/
├── server.js          # Express server + all API routes
├── db.js              # JSON file database helper
├── data/db.json        # Auto-generated data store
├── package.json
└── public/
    ├── index.html      # Login / Register
    ├── feed.html        # Main feed
    ├── people.html       # Browse/search users
    ├── profile.html      # User profile page
    ├── admin.html        # Admin dashboard
    ├── css/style.css
    └── js/common.js      # Shared helpers
```

## Notes
- This uses a simple JSON-file database for zero-configuration setup. For production, swap `db.js` for a real database (MongoDB, PostgreSQL, etc.) — the rest of the app won't need much change since all data access goes through `readDB()`/`writeDB()`.
