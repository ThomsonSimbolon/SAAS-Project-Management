# SAAS-Project-Management

Platform Manajemen Proyek SaaS Modern dengan Papan Kanban Real-Time, Manajemen Anggota & Peran (RBAC), serta Pelacakan Aktivitas.

## 🚀 Fitur Utama
- **Landing Page & Autentikasi Modern**: Split-screen design dengan tema ultra-premium.
- **Papan Kanban Interaktif**: Drag & drop tugas antar kolom dengan fractional indexing.
- **Manajemen Organisasi & Anggota**: Hirarki peran berbasis RBAC (`Owner`, `Admin`, `Project Manager`, `Member`).
- **Real-Time Updates**: Notifikasi & pembaruan status proyek secara instan via SSE/WebSockets.
- **Database Seeder**: Data dummy akun & proyek siap pakai untuk pengujian.

## 🛠️ Teknologi yang Digunakan
- **Frontend**: React (Vite), Tailwind CSS, Lucide React Icons, React Router DOM.
- **Backend**: Node.js, Express.js, Prisma ORM, MySQL, JWT, Bcrypt, Zod.

## ⚡ Cara Menjalankan Project

### 1. Backend Setup
```bash
cd backend
npm install
npm run seed  # Mengisi data seed dummy akun & proyek
npm run dev   # Menjalankan server backend pada http://localhost:5000
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev   # Menjalankan dev server frontend pada http://localhost:5173
```

## 🔑 Akun Default Seeder (Testing)
Password untuk semua akun: `Password123!`
- 👑 **Owner**: `owner@acme.com`
- 🛡️ **Admin**: `admin@acme.com`
- 📊 **Project Manager**: `pm@acme.com`
- 👤 **Member**: `member@acme.com`
