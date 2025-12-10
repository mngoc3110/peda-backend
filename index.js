const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 10000;

// middleware
app.use(cors());
app.use(express.json());

// đường dẫn tới db.json
const dbPath = path.join(__dirname, "db.json");

function readDb() {
  const raw = fs.readFileSync(dbPath, "utf8");
  return JSON.parse(raw);
}

function writeDb(db) {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf8");
}

// ====== USERS ======

// GET /api/users – lấy danh sách user
app.get("/api/users", (req, res) => {
  const db = readDb();
  res.json(db.users);
});

// POST /api/users – đăng ký user mới
app.post("/api/users", (req, res) => {
  const db = readDb();
  const users = db.users || [];

  const {
    name,
    username,
    password,
    role,
    avatarUrl,
    reputation,
    isApproved,
    className,
    school,
    subject,
    workplace,
    jobTitle
  } = req.body;

  if (!name || !username || !password || !role) {
    return res.status(400).json({ message: "Thiếu thông tin bắt buộc." });
  }

  if (users.some((u) => u.username === username)) {
    return res.status(400).json({ message: "Username đã tồn tại." });
  }

  const newUser = {
    id: `user_${Date.now()}`,
    name,
    username,
    password, // có thể bỏ khi trả về cho FE
    role,
    avatarUrl:
      avatarUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(
        name
      )}&background=random`,
    reputation: reputation ?? 0,
    isApproved: isApproved ?? true,
    className,
    school,
    subject,
    workplace,
    jobTitle
  };

  users.push(newUser);
  db.users = users;
  writeDb(db);

  const { password: _, ...safeUser } = newUser;
  res.status(201).json(safeUser);
});

// POST /api/auth/login – đăng nhập
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  const db = readDb();
  const users = db.users || [];

  const user = users.find(
    (u) => u.username === username && u.password === password
  );

  if (!user) {
    return res
      .status(401)
      .json({ message: "Tên đăng nhập hoặc mật khẩu không đúng." });
  }

  if (!user.isApproved) {
    return res.status(403).json({ message: "Tài khoản chưa được duyệt." });
  }

  const { password: _, ...safeUser } = user;
  res.json(safeUser);
});

// TODO: sau này có thể thêm:
//  - /api/announcements
//  - /api/assignments
//  - /api/grades
//  ... dùng chung cách readDb / writeDb

app.listen(PORT, () => {
  console.log(`Pedasys backend running at http://localhost:${PORT}`);
});