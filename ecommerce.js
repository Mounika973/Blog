const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const session = require("express-session");
const bcrypt = require("bcrypt");

const app = express();
app.use(bodyParser.urlencoded({ extended: true }));

app.use(session({
  secret: "secret-key",
  resave: false,
  saveUninitialized: true
}));

mongoose.connect("mongodb://127.0.0.1:27017/blogAuthDB", {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log("✅ MongoDB Connected"));

const userSchema = new mongoose.Schema({
  username: String,
  password: String
});
const User = mongoose.model("User", userSchema);

const commentSchema = new mongoose.Schema({
  user: String,
  content: String
});

const postSchema = new mongoose.Schema({
  title: String,
  content: String,
  author: String,
  comments: [commentSchema]
});
const Post = mongoose.model("Post", postSchema);

// Middleware to check login
function isLoggedIn(req, res, next) {
  if (req.session.user) next();
  else res.redirect("/login");
}

app.get("/", async (req, res) => {
  const posts = await Post.find();
  const user = req.session.user;

  const postList = posts.map(p => `
    <div class="post">
      <h2>${p.title}</h2>
      <p>${p.content}</p>
      <p><strong>Author:</strong> ${p.author}</p>
      <form method="POST" action="/comment/${p._id}">
        <input name="comment" placeholder="Add a comment..." required />
        <button type="submit">Comment</button>
      </form>
      <div class="comments">
        ${p.comments.map(c => `<p><strong>${c.user}:</strong> ${c.content}</p>`).join("")}
      </div>
      ${user === p.author ? `
        <form method="GET" action="/edit/${p._id}"><button>Edit</button></form>
        <form method="POST" action="/delete/${p._id}"><button>Delete</button></form>
      ` : ""}
    </div>
  `).join("");

  res.send(`
    <html>
    <head>
      <title>Blog Platform</title>
      <style>
        body { font-family: sans-serif; background: #f0f2f5; margin: 0; padding: 0; }
        .container { max-width: 800px; margin: auto; padding: 20px; background: white; border-radius: 10px; }
        h1 { color: #4f46e5; }
        form input, form textarea { width: 100%; padding: 10px; margin: 5px 0; }
        button { padding: 5px 10px; margin: 5px 0; background: #4f46e5; color: white; border: none; border-radius: 4px; }
        .post { border-top: 1px solid #ccc; padding: 10px 0; }
        .comments { margin-left: 20px; font-size: 14px; }
        a { margin-right: 10px; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>📝 Welcome ${user || "Guest"}</h1>
        ${user ? `
          <form method="POST" action="/add">
            <input name="title" placeholder="Title" required />
            <textarea name="content" placeholder="Content" required></textarea>
            <button type="submit">Add Post</button>
          </form>
          <form method="POST" action="/logout"><button>Logout</button></form>
        ` : `
          <a href="/login">Login</a><a href="/signup">Sign Up</a>
        `}
        ${postList}
      </div>
    </body>
    </html>
  `);
});

// Signup
app.get("/signup", (req, res) => {
  res.send(`<form method="POST" action="/signup">
    <input name="username" placeholder="Username" required />
    <input type="password" name="password" placeholder="Password" required />
    <button>Sign Up</button>
  </form>`);
});

app.post("/signup", async (req, res) => {
  const { username, password } = req.body;
  const hash = await bcrypt.hash(password, 10);
  await User.create({ username, password: hash });
  res.redirect("/login");
});

// Login
app.get("/login", (req, res) => {
  res.send(`<form method="POST" action="/login">
    <input name="username" placeholder="Username" required />
    <input type="password" name="password" placeholder="Password" required />
    <button>Login</button>
  </form>`);
});

app.post("/login", async (req, res) => {
  const user = await User.findOne({ username: req.body.username });
  if (user && await bcrypt.compare(req.body.password, user.password)) {
    req.session.user = user.username;
    res.redirect("/");
  } else {
    res.send("Login failed. <a href='/login'>Try again</a>");
  }
});

// Logout
app.post("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

// Add Post
app.post("/add", isLoggedIn, async (req, res) => {
  await Post.create({ ...req.body, author: req.session.user });
  res.redirect("/");
});

// Comment
app.post("/comment/:id", isLoggedIn, async (req, res) => {
  await Post.findByIdAndUpdate(req.params.id, {
    $push: { comments: { user: req.session.user, content: req.body.comment } }
  });
  res.redirect("/");
});

// Delete Post
app.post("/delete/:id", isLoggedIn, async (req, res) => {
  await Post.deleteOne({ _id: req.params.id, author: req.session.user });
  res.redirect("/");
});

// Edit Page
app.get("/edit/:id", isLoggedIn, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (post.author !== req.session.user) return res.redirect("/");

  res.send(`<form method="POST" action="/edit/${post._id}">
    <input name="title" value="${post.title}" required />
    <textarea name="content" required>${post.content}</textarea>
    <button>Update</button>
  </form>`);
});

// Edit Post
app.post("/edit/:id", isLoggedIn, async (req, res) => {
  await Post.findOneAndUpdate(
    { _id: req.params.id, author: req.session.user },
    { title: req.body.title, content: req.body.content }
  );
  res.redirect("/");
});

app.listen(3000, () => console.log("✅ Server running at http://localhost:3000"));