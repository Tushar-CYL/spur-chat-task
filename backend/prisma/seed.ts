/**
 * Seed script — creates a demo conversation so the DB is non-empty on first run
 * and reviewers can immediately see persistence working.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.conversation.count();
  if (existing > 0) {
    console.log(`Seed skipped — ${existing} conversation(s) already exist.`);
    return;
  }

  const conversation = await prisma.conversation.create({
    data: {
      channel: "web",
      messages: {
        create: [
          { sender: "user", text: "Hi, what's your return policy?" },
          {
            sender: "ai",
            text:
              "Happy to help! You can return any unused item within 30 days of " +
              "delivery for a full refund. Just keep the original packaging.",
          },
        ],
      },
    },
    include: { messages: true },
  });

  console.log(
    `Seeded conversation ${conversation.id} with ${conversation.messages.length} messages.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
