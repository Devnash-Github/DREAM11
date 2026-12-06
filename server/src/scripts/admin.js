// Grant or revoke the admin role. Server-side only: there is deliberately no API for this.
//   npm run admin:grant  -- someone@example.com
//   npm run admin:revoke -- someone@example.com
//   npm run admin:list
import mongoose from 'mongoose';
import { connectDb, User } from '../db/models.js';

const [action, email] = process.argv.slice(2);

async function main() {
  if (!['grant', 'revoke', 'list'].includes(action) || (action !== 'list' && !email)) {
    console.error('Usage: node src/scripts/admin.js grant|revoke <email>  |  node src/scripts/admin.js list');
    process.exitCode = 1;
    return;
  }
  await connectDb();
  if (action === 'list') {
    const admins = await User.find({ role: 'admin' }).select('email name').lean();
    console.log(admins.length ? admins.map((a) => `${a.email} (${a.name})`).join('\n') : 'No admins yet.');
    return;
  }
  const role = action === 'grant' ? 'admin' : 'user';
  const user = await User.findOneAndUpdate({ email: email.toLowerCase().trim() }, { role }, { new: true });
  if (!user) {
    console.error(`No account with email ${email}. Sign up in the app first, then run this again.`);
    process.exitCode = 1;
    return;
  }
  console.log(`${user.email} is now ${role === 'admin' ? 'an admin' : 'a regular user'}. They may need to sign in again to see the change.`);
}

main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
