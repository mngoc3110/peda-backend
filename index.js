const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 10000;

// ====== ĐƯỜNG DẪN DB VÀ THƯ MỤC UPLOAD ======
const dbPath = path.join(__dirname, "db.json");
const uploadDir = path.join(__dirname, "uploads");

// Tạo thư mục uploads nếu chưa có
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Cấu hình Multer (lưu file lên thư mục uploads/)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const timestamp = Date.now();
    cb(null, `${timestamp}-${file.originalname}`);
  },
});

const upload = multer({ storage });

// ====== MIDDLEWARE ======
app.use(cors());
app.use(express.json());

// Cho phép truy cập file tĩnh trong /uploads
app.use("/uploads", express.static(uploadDir));

// ====== HÀM ĐỌC / GHI db.json ======
function readDb() {
  const raw = fs.readFileSync(dbPath, "utf8");
  return JSON.parse(raw);
}

function writeDb(db) {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf8");
}

// =====================================================================
//                               USERS
// =====================================================================

// GET /api/users – lấy danh sách user
app.get("/api/users", (req, res) => {
  const db = readDb();
  res.json(db.users || []);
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
    jobTitle,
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
    password,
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
    jobTitle,
  };

  users.push(newUser);
  db.users = users;
  writeDb(db);

  const { password: _, ...safeUser } = newUser;
  res.status(201).json(safeUser);
});

// =====================================================================
//                               AUTH
// =====================================================================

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

// =====================================================================
//                           SUBMISSIONS (BÀI NỘP)
// =====================================================================

// GET /api/submissions – giáo viên xem TẤT CẢ bài nộp
app.get("/api/submissions", (req, res) => {
  const db = readDb();
  res.json(db.submissions || []);
});

// GET /api/submissions/by-assignment/:assignmentId – lọc theo bài tập
app.get("/api/submissions/by-assignment/:assignmentId", (req, res) => {
  const db = readDb();
  const all = db.submissions || [];
  const filtered = all.filter(
    (s) => s.assignmentId === req.params.assignmentId
  );
  res.json(filtered);
});

// POST /api/submissions/upload – học sinh nộp bài (upload file)
app.post(
  "/api/submissions/upload",
  upload.single("file"), // field "file" trong FormData
  (req, res) => {
    try {
      const db = readDb();
      const submissions = db.submissions || [];

      const { assignmentId, studentId } = req.body;
      const file = req.file;

      if (!assignmentId || !studentId || !file) {
        return res.status(400).json({ message: "Thiếu dữ liệu nộp bài." });
      }

      // Đường dẫn file để FE dùng (mở trực tiếp)
      const fileUrl = `/uploads/${file.filename}`;

      const newSubmission = {
        id: `sub_${Date.now()}`,
        assignmentId,
        studentId,
        fileName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        fileUrl,
        submittedAt: new Date().toISOString(),
        // Các trường chấm điểm sẽ thêm sau
        score: null,
        feedback: "",
      };

      submissions.push(newSubmission);
      db.submissions = submissions;
      writeDb(db);

      res.status(201).json(newSubmission);
    } catch (err) {
      console.error("Lỗi khi nộp bài:", err);
      res.status(500).json({ message: "Lỗi server khi nộp bài." });
    }
  }
);

// PATCH /api/submissions/:id/grade – giáo viên chấm điểm & nhận xét
app.patch("/api/submissions/:id/grade", (req, res) => {
  try {
    const { id } = req.params;
    const { score, feedback } = req.body;

    const db = readDb();
    const submissions = db.submissions || [];
    const idx = submissions.findIndex((s) => s.id === id);

    if (idx === -1) {
      return res.status(404).json({ message: "Không tìm thấy bài nộp." });
    }

    // Cập nhật điểm và/hoặc feedback
    if (typeof score !== "undefined") {
      submissions[idx].score = score;
    }
    if (typeof feedback === "string") {
      submissions[idx].feedback = feedback;
    }

    db.submissions = submissions;
    writeDb(db);

    res.json(submissions[idx]);
  } catch (err) {
    console.error("Lỗi khi chấm điểm:", err);
    res.status(500).json({ message: "Lỗi server khi chấm điểm." });
  }
});

// =====================================================================
//                               SERVER
// =====================================================================
app.listen(PORT, () => {
  console.log(`Pedasys backend running at http://localhost:${PORT}`);
});