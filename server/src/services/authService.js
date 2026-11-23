/**
 * Kyra — registration, sign-in and own-profile changes.
 */
import bcrypt from 'bcryptjs';
import * as users from '../repositories/userRepository.js';
import { config } from '../config/index.js';
import { generateToken } from '../middleware/auth.js';
import { badRequest, unauthorized } from '../lib/http.js';

/**
 * Compared against when an email is unknown, so a failed sign-in takes about as
 * long either way and cannot be used to discover which addresses have accounts.
 */
const DUMMY_HASH = bcrypt.hashSync('kyra-timing-equalizer', 10);

export async function register(input) {
  const { name, email, password, role, organization, avatar, bio } = input;

  if (await users.findByEmail(email)) throw badRequest('An account with this email already exists');

  const user = await users.create({
    name,
    email,
    password: await bcrypt.hash(password, config.bcryptRounds),
    role: role || 'Fullstack Developer',
    organization: organization || 'University Project Team',
    avatar: avatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
    bio: bio || 'Passionate software builder building next-gen apps.'
  });

  // Pending invitations addressed to this email become live memberships.
  // NOTE: email ownership is not verified — see the security notes in README.
  await users.claimInvitations(email, user.id);

  return { token: generateToken(user), user };
}

export async function login(email, password) {
  const user = await users.findByEmail(email);
  const matches = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  // An account with no password hash can never be signed into with a password.
  if (!user || !user.password || !matches) throw unauthorized('Invalid email or password');

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    bio: user.bio,
    organization: user.organization,
    specialization: user.specialization,
    experienceYears: user.experienceYears,
    createdAt: user.createdAt
  };
  return { token: generateToken(safeUser), user: safeUser };
}

export async function profile(userId) {
  const [user, completedTasks] = await users.profileWithStats(userId);
  const { _count, ...rest } = user;
  return {
    ...rest,
    stats: { assignedTasks: _count.tasks, completedTasks, commitsCount: _count.commits }
  };
}

export function updateProfile(userId, changes) {
  return users.update(userId, changes);
}

export function deleteAccount(userId) {
  return users.remove(userId);
}
