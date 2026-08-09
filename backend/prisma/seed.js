import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const BCRYPT_COST = 12;
const DEFAULT_PASSWORD = 'Password123!';

async function main() {
  console.log('🌱 Starting database seeding...');

  // Hash default password
  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, BCRYPT_COST);

  // 1. Create or upsert users for each role
  console.log('👤 Creating users...');

  const ownerUser = await prisma.user.upsert({
    where: { email: 'owner@acme.com' },
    update: { passwordHash, emailVerifiedAt: new Date() },
    create: {
      name: 'Owner Acme',
      email: 'owner@acme.com',
      passwordHash,
      emailVerifiedAt: new Date(),
      status: 'active',
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@acme.com' },
    update: { passwordHash, emailVerifiedAt: new Date() },
    create: {
      name: 'Admin Acme',
      email: 'admin@acme.com',
      passwordHash,
      emailVerifiedAt: new Date(),
      status: 'active',
    },
  });

  const pmUser = await prisma.user.upsert({
    where: { email: 'pm@acme.com' },
    update: { passwordHash, emailVerifiedAt: new Date() },
    create: {
      name: 'PM Acme',
      email: 'pm@acme.com',
      passwordHash,
      emailVerifiedAt: new Date(),
      status: 'active',
    },
  });

  const memberUser = await prisma.user.upsert({
    where: { email: 'member@acme.com' },
    update: { passwordHash, emailVerifiedAt: new Date() },
    create: {
      name: 'Member Acme',
      email: 'member@acme.com',
      passwordHash,
      emailVerifiedAt: new Date(),
      status: 'active',
    },
  });

  console.log('  ✅ Users created:');
  console.log(`     - Owner:           ${ownerUser.email}`);
  console.log(`     - Admin:           ${adminUser.email}`);
  console.log(`     - Project Manager: ${pmUser.email}`);
  console.log(`     - Member:          ${memberUser.email}`);

  // 2. Create or upsert Organization
  console.log('🏢 Creating organization...');
  const org = await prisma.organization.upsert({
    where: { slug: 'acme-corp' },
    update: { ownerId: ownerUser.id },
    create: {
      name: 'Acme Corporation',
      slug: 'acme-corp',
      ownerId: ownerUser.id,
      plan: 'pro',
      maxProjects: 10,
      maxMembers: 20,
    },
  });

  console.log(`  ✅ Organization created: ${org.name} (${org.slug})`);

  // 3. Create Organization Memberships for each role
  console.log('👥 Assigning organization roles...');
  const memberships = [
    { userId: ownerUser.id, role: 'owner' },
    { userId: adminUser.id, role: 'admin' },
    { userId: pmUser.id, role: 'project_manager' },
    { userId: memberUser.id, role: 'member' },
  ];

  for (const m of memberships) {
    await prisma.organizationMember.upsert({
      where: {
        orgId_userId: {
          orgId: org.id,
          userId: m.userId,
        },
      },
      update: { role: m.role, status: 'active' },
      create: {
        orgId: org.id,
        userId: m.userId,
        role: m.role,
        status: 'active',
        joinedAt: new Date(),
      },
    });
  }

  console.log('  ✅ Organization memberships assigned.');

  // 4. Create Sample Project
  console.log('📁 Creating sample project...');
  let project = await prisma.project.findFirst({
    where: { orgId: org.id, name: 'Website Redesign' },
  });

  if (!project) {
    project = await prisma.project.create({
      data: {
        orgId: org.id,
        name: 'Website Redesign',
        description: 'Proyek desain ulang landing page dan dashboard SaaS ProjectFlow.',
        createdBy: ownerUser.id,
        status: 'active',
      },
    });
  }

  console.log(`  ✅ Project ready: ${project.name}`);

  // Add Project Members
  const projectMembers = [ownerUser.id, adminUser.id, pmUser.id, memberUser.id];
  for (const userId of projectMembers) {
    await prisma.projectMember.upsert({
      where: {
        projectId_userId: {
          projectId: project.id,
          userId,
        },
      },
      update: {},
      create: {
        projectId: project.id,
        userId,
      },
    });
  }

  // 5. Create Board & Columns
  console.log('📌 Creating Board & Columns...');
  const board = await prisma.board.upsert({
    where: { projectId: project.id },
    update: {},
    create: {
      projectId: project.id,
    },
  });

  const columnsData = [
    { name: 'To Do', order: 1000, isDefault: true },
    { name: 'In Progress', order: 2000, isDefault: false },
    { name: 'Done', order: 3000, isDefault: false },
  ];

  const columns = {};
  for (const col of columnsData) {
    let existingCol = await prisma.boardColumn.findFirst({
      where: { boardId: board.id, name: col.name },
    });
    if (!existingCol) {
      existingCol = await prisma.boardColumn.create({
        data: {
          boardId: board.id,
          name: col.name,
          order: col.order,
          isDefault: col.isDefault,
        },
      });
    }
    columns[col.name] = existingCol;
  }

  // 6. Create Sample Tasks
  console.log('📋 Creating sample tasks...');
  const sampleTasks = [
    {
      title: 'Desain Landing Page & Auth Flow',
      description: 'Buat tampilan ultra-premium untuk landing page, login, dan register.',
      column: columns['Done'],
      priority: 'high',
      creatorId: ownerUser.id,
      assigneeId: pmUser.id,
      order: 1000,
    },
    {
      title: 'Implementasi Real-time Kanban Drag & Drop',
      description: 'Integrasi Soketi/Pusher untuk pembaruan status posisi tugas secara real-time.',
      column: columns['In Progress'],
      priority: 'urgent',
      creatorId: pmUser.id,
      assigneeId: memberUser.id,
      order: 1000,
    },
    {
      title: 'Audit Keamanan RBAC & Transaksi Organisasi',
      description: 'Pemeriksaan akses per peran (Owner, Admin, PM, Member) pada setiap API endpoint.',
      column: columns['To Do'],
      priority: 'medium',
      creatorId: adminUser.id,
      assigneeId: adminUser.id,
      order: 1000,
    },
  ];

  for (const taskData of sampleTasks) {
    const existingTask = await prisma.task.findFirst({
      where: { projectId: project.id, title: taskData.title },
    });

    if (!existingTask) {
      await prisma.task.create({
        data: {
          projectId: project.id,
          boardId: board.id,
          columnId: taskData.column.id,
          title: taskData.title,
          description: taskData.description,
          priority: taskData.priority,
          order: taskData.order,
          createdBy: taskData.creatorId,
          assignees: {
            create: {
              userId: taskData.assigneeId,
            },
          },
        },
      });
      console.log(`     - Task created: "${taskData.title}" [${taskData.column.name}]`);
    }
  }

  console.log('\n🎉 Database seeding completed successfully!');
  console.log('=====================================================');
  console.log('🔑 AKUN DUMMY SIAP PAKAI UNTUK TESTING:');
  console.log('   Password untuk semua akun: Password123!');
  console.log('-----------------------------------------------------');
  console.log('   1. OWNER:           owner@acme.com');
  console.log('   2. ADMIN:           admin@acme.com');
  console.log('   3. PROJECT MANAGER: pm@acme.com');
  console.log('   4. MEMBER:          member@acme.com');
  console.log('=====================================================\n');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
