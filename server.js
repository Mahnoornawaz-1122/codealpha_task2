const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const { readDB, writeDB, genId } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(session({
  secret: 'mini-social-app-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 } // 7 days
}));

app.use(express.static(path.join(__dirname, 'public')));

// ---------- Seed admin account on startup ----------
function seedAdmin() {
  const db = readDB();
  const adminExists = db.users.some(u => u.role === 'admin');
  if (!adminExists) {
    db.users.push({
      id: genId(),
      username: 'admin',
      email: 'admin@miniapp.com',
      passwordHash: bcrypt.hashSync('admin123', 10),
      bio: 'Platform Administrator',
      avatar: '',
      role: 'admin',
      createdAt: new Date().toISOString()
    });
    writeDB(db);
    console.log('Seeded default admin account -> username: admin | password: admin123');
  }
}
seedAdmin();

// ---------- Helpers ----------
function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
  next();
}

function requireAdmin(req, res, next) {
  const db = readDB();
  const user = db.users.find(u => u.id === req.session.userId);
  if (!user || user.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
  next();
}

function getUserStats(db, userId) {
  const followers = db.follows.filter(f => f.followingId === userId).length;
  const following = db.follows.filter(f => f.followerId === userId).length;
  const postsCount = db.posts.filter(p => p.userId === userId).length;
  return { followers, following, postsCount };
}

function decoratePost(db, post, currentUserId) {
  const author = db.users.find(u => u.id === post.userId);
  const likesCount = db.likes.filter(l => l.postId === post.id).length;
  const likedByMe = currentUserId ? db.likes.some(l => l.postId === post.id && l.userId === currentUserId) : false;
  const comments = db.comments
    .filter(c => c.postId === post.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map(c => {
      const cAuthor = db.users.find(u => u.id === c.userId);
      return {
        id: c.id,
        content: c.content,
        createdAt: c.createdAt,
        userId: c.userId,
        username: cAuthor ? cAuthor.username : '[deleted]',
        avatar: cAuthor ? cAuthor.avatar : ''
      };
    });
  return {
    id: post.id,
    content: post.content,
    image: post.image || '',
    createdAt: post.createdAt,
    userId: post.userId,
    username: author ? author.username : '[deleted]',
    avatar: author ? author.avatar : '',
    likesCount,
    likedByMe,
    comments
  };
}

// ================= AUTH ROUTES =================

app.post('/api/register', (req, res) => {
  const { username, email, password, bio } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Username, email and password are required' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters' });
  }
  const db = readDB();
  const exists = db.users.some(u => u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === email.toLowerCase());
  if (exists) return res.status(400).json({ error: 'Username or email already taken' });

  const newUser = {
    id: genId(),
    username,
    email,
    passwordHash: bcrypt.hashSync(password, 10),
    bio: bio || '',
    avatar: '',
    role: 'user', // public registration can never create an admin
    createdAt: new Date().toISOString()
  };
  db.users.push(newUser);
  writeDB(db);
  req.session.userId = newUser.id;
  res.json({ user: publicUser(newUser) });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.username.toLowerCase() === (username || '').toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }
  req.session.userId = user.id;
  res.json({ user: publicUser(user) });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const db = readDB();
  const user = db.users.find(u => u.id === req.session.userId);
  if (!user) return res.json({ user: null });
  res.json({ user: { ...publicUser(user), stats: getUserStats(db, user.id) } });
});

// ================= USER / PROFILE ROUTES =================

app.get('/api/users/:id', requireAuth, (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const stats = getUserStats(db, user.id);
  const isFollowing = db.follows.some(f => f.followerId === req.session.userId && f.followingId === user.id);
  const posts = db.posts
    .filter(p => p.userId === user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(p => decoratePost(db, p, req.session.userId));
  res.json({ user: { ...publicUser(user), stats, isFollowing, isMe: user.id === req.session.userId }, posts });
});

app.put('/api/users/:id', requireAuth, (req, res) => {
  if (req.params.id !== req.session.userId) return res.status(403).json({ error: 'Cannot edit another user' });
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { bio, avatar } = req.body;
  if (typeof bio === 'string') user.bio = bio;
  if (typeof avatar === 'string') user.avatar = avatar;
  writeDB(db);
  res.json({ user: publicUser(user) });
});

app.get('/api/users', requireAuth, (req, res) => {
  const db = readDB();
  const q = (req.query.q || '').toLowerCase();
  const results = db.users
    .filter(u => u.role !== 'admin')
    .filter(u => !q || u.username.toLowerCase().includes(q))
    .map(u => ({ ...publicUser(u), stats: getUserStats(db, u.id) }));
  res.json({ users: results });
});

// ================= FOLLOW ROUTES =================

app.post('/api/follow/:id', requireAuth, (req, res) => {
  const targetId = req.params.id;
  if (targetId === req.session.userId) return res.status(400).json({ error: 'Cannot follow yourself' });
  const db = readDB();
  const target = db.users.find(u => u.id === targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const already = db.follows.some(f => f.followerId === req.session.userId && f.followingId === targetId);
  if (!already) {
    db.follows.push({ id: genId(), followerId: req.session.userId, followingId: targetId });
    writeDB(db);
  }
  res.json({ ok: true, isFollowing: true });
});

app.post('/api/unfollow/:id', requireAuth, (req, res) => {
  const targetId = req.params.id;
  const db = readDB();
  db.follows = db.follows.filter(f => !(f.followerId === req.session.userId && f.followingId === targetId));
  writeDB(db);
  res.json({ ok: true, isFollowing: false });
});

// ================= POST ROUTES =================

app.get('/api/posts', requireAuth, (req, res) => {
  const db = readDB();
  const scope = req.query.scope || 'all'; // 'all' | 'following'
  let posts = db.posts.slice();
  if (scope === 'following') {
    const followingIds = db.follows.filter(f => f.followerId === req.session.userId).map(f => f.followingId);
    followingIds.push(req.session.userId);
    posts = posts.filter(p => followingIds.includes(p.userId));
  }
  posts = posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ posts: posts.map(p => decoratePost(db, p, req.session.userId)) });
});

app.post('/api/posts', requireAuth, (req, res) => {
  const { content, image } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: 'Post content cannot be empty' });
  const db = readDB();
  const post = {
    id: genId(),
    userId: req.session.userId,
    content: content.trim(),
    image: image || '',
    createdAt: new Date().toISOString()
  };
  db.posts.push(post);
  writeDB(db);
  res.json({ post: decoratePost(db, post, req.session.userId) });
});

app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const db = readDB();
  const post = db.posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const requester = db.users.find(u => u.id === req.session.userId);
  if (post.userId !== req.session.userId && requester.role !== 'admin') {
    return res.status(403).json({ error: 'Not allowed' });
  }
  db.posts = db.posts.filter(p => p.id !== req.params.id);
  db.comments = db.comments.filter(c => c.postId !== req.params.id);
  db.likes = db.likes.filter(l => l.postId !== req.params.id);
  writeDB(db);
  res.json({ ok: true });
});

app.post('/api/posts/:id/like', requireAuth, (req, res) => {
  const db = readDB();
  const post = db.posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const existing = db.likes.find(l => l.postId === post.id && l.userId === req.session.userId);
  if (existing) {
    db.likes = db.likes.filter(l => l.id !== existing.id);
  } else {
    db.likes.push({ id: genId(), postId: post.id, userId: req.session.userId });
  }
  writeDB(db);
  const likesCount = db.likes.filter(l => l.postId === post.id).length;
  res.json({ ok: true, liked: !existing, likesCount });
});

app.post('/api/posts/:id/comment', requireAuth, (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) return res.status(400).json({ error: 'Comment cannot be empty' });
  const db = readDB();
  const post = db.posts.find(p => p.id === req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const comment = {
    id: genId(),
    postId: post.id,
    userId: req.session.userId,
    content: content.trim(),
    createdAt: new Date().toISOString()
  };
  db.comments.push(comment);
  writeDB(db);
  res.json({ post: decoratePost(db, post, req.session.userId) });
});

app.delete('/api/comments/:id', requireAuth, (req, res) => {
  const db = readDB();
  const comment = db.comments.find(c => c.id === req.params.id);
  if (!comment) return res.status(404).json({ error: 'Comment not found' });
  const requester = db.users.find(u => u.id === req.session.userId);
  if (comment.userId !== req.session.userId && requester.role !== 'admin') {
    return res.status(403).json({ error: 'Not allowed' });
  }
  db.comments = db.comments.filter(c => c.id !== req.params.id);
  writeDB(db);
  res.json({ ok: true });
});

// ================= ADMIN ROUTES =================

app.get('/api/admin/stats', requireAuth, requireAdmin, (req, res) => {
  const db = readDB();
  res.json({
    totalUsers: db.users.filter(u => u.role !== 'admin').length,
    totalPosts: db.posts.length,
    totalComments: db.comments.length,
    totalFollows: db.follows.length
  });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const db = readDB();
  const users = db.users
    .filter(u => u.role !== 'admin')
    .map(u => ({ ...publicUser(u), stats: getUserStats(db, u.id) }));
  res.json({ users });
});

app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  const db = readDB();
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.role === 'admin') return res.status(400).json({ error: 'Cannot delete admin' });
  db.users = db.users.filter(u => u.id !== req.params.id);
  db.posts = db.posts.filter(p => p.userId !== req.params.id);
  db.comments = db.comments.filter(c => c.userId !== req.params.id);
  db.likes = db.likes.filter(l => l.userId !== req.params.id);
  db.follows = db.follows.filter(f => f.followerId !== req.params.id && f.followingId !== req.params.id);
  writeDB(db);
  res.json({ ok: true });
});

app.get('/api/admin/posts', requireAuth, requireAdmin, (req, res) => {
  const db = readDB();
  const posts = db.posts
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(p => decoratePost(db, p, req.session.userId));
  res.json({ posts });
});

app.get('/api/admin/comments', requireAuth, requireAdmin, (req, res) => {
  const db = readDB();
  const comments = db.comments
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(c => {
      const author = db.users.find(u => u.id === c.userId);
      const post = db.posts.find(p => p.id === c.postId);
      return {
        ...c,
        username: author ? author.username : '[deleted]',
        postContent: post ? post.content.slice(0, 60) : '[deleted post]'
      };
    });
  res.json({ comments });
});

app.listen(PORT, () => {
  console.log(`Mini Social App running at http://localhost:${PORT}`);
});
