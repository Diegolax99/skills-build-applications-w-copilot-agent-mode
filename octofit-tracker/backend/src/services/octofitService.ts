import mongoose from 'mongoose';
import { Activity, Team, User, Workout } from '../models/index.js';

function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError('Invalid activity input', 400);
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string' ||
    typeof teamId !== 'string' ||
    typeof type !== 'string' ||
    !type.trim() ||
    typeof minutes !== 'number' ||
    !Number.isFinite(minutes) ||
    minutes < 1
  ) {
    throw httpError('Invalid activity input', 400);
  }

  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw httpError('Invalid activity references', 400);
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id').lean(),
    Team.findById(teamId).select('_id').lean(),
  ]);
  if (!user || !team) {
    throw httpError('Activity user or team not found', 404);
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError('Invalid team input', 400);
  }

  const { name, mascot, members } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };
  if (typeof name !== 'string' || !name.trim()) {
    throw httpError('Team name is required', 400);
  }
  if (typeof mascot !== 'string' || !mascot.trim()) {
    throw httpError('Team mascot is required', 400);
  }

  let memberIds: string[] = [];
  if (members !== undefined) {
    if (!Array.isArray(members) || members.some((member) => typeof member !== 'string' || !mongoose.isValidObjectId(member))) {
      throw httpError('Invalid team members', 400);
    }
    memberIds = members;
  }
  if (memberIds.length > 0) {
    const count = await User.countDocuments({ _id: { $in: memberIds } });
    if (count !== memberIds.length) {
      throw httpError('Team member not found', 404);
    }
  }

  return Team.create({ name: name.trim(), mascot: mascot.trim(), members: memberIds });
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
  ]);
  const teams = await Team.find({
    _id: { $in: totals.map((entry) => entry._id) },
  }).lean();
  const teamNames = new Map(teams.map((team) => [team._id.toString(), team.name]));

  return totals
    .map((entry) => ({
      teamName: teamNames.get(entry._id.toString()) ?? 'Unknown team',
      totalPoints: entry.totalPoints,
    }))
    .filter((entry) => entry.teamName !== 'Unknown team')
    .sort((left, right) => right.totalPoints - left.totalPoints || left.teamName.localeCompare(right.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  if (typeof userEmail !== 'string' || !userEmail.trim()) {
    throw httpError('User email is required', 400);
  }

  const escapedEmail = userEmail.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const user = await User.findOne({ email: { $regex: `^${escapedEmail}$`, $options: 'i' } }).lean();
  if (!user) {
    throw httpError('User not found', 404);
  }

  const recentActivity = await Activity.findOne({ user: user._id })
    .sort({ occurredAt: -1 })
    .lean();

  const activityFocus = recentActivity?.type === 'strength'
    ? 'strength'
    : recentActivity?.type === 'walk'
      ? 'mobility'
      : recentActivity?.type === 'run' || recentActivity?.type === 'cycle'
        ? 'endurance'
        : undefined;
  const preferredFocus = typeof user.fitnessGoal === 'string' && user.fitnessGoal.trim()
    ? user.fitnessGoal.trim().toLowerCase()
    : activityFocus;

  const workouts = await Workout.find().lean();
  const matching = workouts.filter((workout) => workout.focus === preferredFocus);
  const fallbacks = workouts.filter((workout) => workout.focus !== preferredFocus);
  const reasonFocus = preferredFocus === activityFocus
    ? `${recentActivity?.type ?? 'recent'} activity`
    : `${preferredFocus} fitness goal`;

  return [...matching, ...fallbacks].map((workout) => ({
    ...workout,
    reason: workout.focus === preferredFocus
      ? `Recommended for your ${reasonFocus} and ${workout.focus} focus.`
      : `Available workout for additional fitness variety.`,
  }));
}

export { User };
