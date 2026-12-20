import {
  CalendarClock,
  CalendarRange,
  Settings,
  Users,
  UsersRound,
} from 'lucide-react'
import {
  button,
  card,
  checkboxField,
  field,
  inDialog,
  inMain,
  pageField,
  timeFields,
  weekGrid,
  weekSwitcher,
} from './practice.helpers'
import {
  above,
  beside,
  click,
  finished,
  ifThere,
  intro,
  look,
  tryIt,
} from './practice.steps'
import type { PracticeGroup, PracticeTour } from './practice.types'

const GROUP_PAGE = '/groups/:groupId'

// --- My schedule -------------------------------------------------------------

const addEntry: PracticeTour = {
  id: 'add-entry',
  title: 'Add a class or a shift',
  summary: 'Fill in an entry on one or more days, up to the point of saving.',
  path: '/schedule',
  steps: [
    intro(
      'add to your schedule',
      'You will open the form and fill it in on the real screen. Nothing you type is saved, and the practice stops before the entry is added.',
    ),
    click(
      button('Add entry'),
      'Open the form',
      'Click <strong>Add entry</strong>. Dragging across the grid opens the same form at the time you drag over.',
    ),
    tryIt(
      field('title'),
      'Title',
      'Name it so you know what it is, such as Math class. Only you see the title: your groups only see that you are busy.',
      beside,
    ),
    tryIt(
      checkboxField('repeats'),
      'Every week, or once',
      'Ticked, the entry comes back every week. Untick it for something that happens once, such as a dentist visit, and pick its date.',
      beside,
    ),
    {
      ...tryIt(
        field('weekdays'),
        'Days',
        'Pick every day it happens, such as Monday, Wednesday and Friday. Each day is saved as its own entry, so one day can be changed later on its own.',
        beside,
      ),
      ...ifThere,
    },
    tryIt(
      timeFields,
      'Start and end',
      'The times are in your own time zone. The end must come after the start, on the same day.',
      beside,
    ),
    {
      ...tryIt(
        field('lastDate'),
        'Last date',
        'Optional. Set it when the class or the job ends, such as the last day of term. Left empty, the entry goes on every week.',
        beside,
      ),
      ...ifThere,
    },
    look(
      button('Add entry'),
      'Saving',
      'In real use you click <strong>Add entry</strong>, and your groups see that time as busy at once. An entry that overlaps one you already have is refused. The practice ends here: nothing was saved.',
    ),
  ],
}

const readWeek: PracticeTour = {
  id: 'read-week',
  title: 'Read your week',
  summary: 'See your entries and the events you are going to, week by week.',
  path: '/schedule',
  steps: [
    intro(
      'read your week',
      'You will look around your own week. Looking changes nothing.',
    ),
    look(
      weekSwitcher,
      'Weeks',
      'The arrows move a week back or ahead. <strong>This week</strong> brings you back to today.',
    ),
    look(
      weekGrid,
      'Your week',
      'Your entries show their titles and times. Events you are going to show too, with their group: click one to see where it is and who is going. Drag across an empty part to add busy time there.',
      above,
    ),
    finished('You looked at your week. Nothing was changed.'),
  ],
}

// --- My groups ---------------------------------------------------------------

const startGroup: PracticeTour = {
  id: 'start-group',
  title: 'Start a group',
  summary: 'Name a new group, up to the point of making it.',
  path: '/groups',
  steps: [
    intro(
      'start a group',
      'You will name a new group on the real screen. The practice stops before the group is made.',
    ),
    click(
      button('New group'),
      'Open the form',
      'Click <strong>New group</strong>.',
    ),
    tryIt(
      field('name'),
      'Group name',
      'A name the members will know, such as Thesis group. It can be changed later.',
      beside,
    ),
    look(
      button('Create group'),
      'Making the group',
      'In real use you click <strong>Create group</strong> and become its owner. Next you invite people. The practice ends here: no group was made.',
    ),
  ],
}

// --- A group's week ----------------------------------------------------------

const findHour: PracticeTour = {
  id: 'find-hour',
  title: 'Find an hour everyone is free',
  summary: 'Read how many members are free at each hour.',
  path: GROUP_PAGE,
  group: 'member',
  steps: [
    intro(
      'find a free hour',
      'You will read your group’s week. Looking changes nothing.',
    ),
    look(
      weekGrid,
      'Free members, hour by hour',
      'Each hour shows how many members are free, such as 3 of 5, or All free. Busy time comes from each member’s schedule, the events they are going to and their connected calendars.',
      above,
    ),
    {
      ...look(
        inMain('section[aria-labelledby="week-members"]'),
        'Who counts',
        'Someone with no schedule yet is never counted as free, so ask every member to put in their week. Times are in your own time zone.',
        above,
      ),
      ...ifThere,
    },
    look(weekSwitcher, 'Other weeks', 'Move a week ahead to plan further out.'),
    finished('You read the group week. Nothing was changed.'),
  ],
}

const bookEvent: PracticeTour = {
  id: 'book-event',
  title: 'Book an event',
  summary: 'Pick a time, a place and who is going, up to the point of booking.',
  path: GROUP_PAGE,
  group: 'member',
  steps: [
    intro(
      'book an event',
      'You will fill in the event form on the real screen. Nothing you type is saved, and the practice stops before the event is booked.',
    ),
    click(
      button('New event'),
      'Open the form',
      'Click <strong>New event</strong>. Dragging across an hour on the grid opens the same form at that time.',
    ),
    tryIt(
      field('title'),
      'Title',
      'What it is for, such as Review session.',
      beside,
    ),
    tryIt(
      field('location'),
      'Location',
      'A room, an address or a meeting link. Everyone going sees it.',
      beside,
    ),
    tryIt(
      field('date'),
      'Day',
      'A day of the week on show. To book in another week, move to that week first.',
      beside,
    ),
    tryIt(
      timeFields,
      'Start and end',
      'You must be free yourself, and the event cannot start in the past. It lasts a day at most.',
      beside,
    ),
    look(
      inDialog('fieldset'),
      'Who can go',
      'Members free at that time are listed and ticked. Untick anyone you do not want to invite. Members who are busy are listed under Cannot go and cannot be added.',
      beside,
    ),
    look(
      button('Create event'),
      'Booking',
      'In real use you click <strong>Create event</strong>. It shows on the week of everyone going, and on your Google or Microsoft calendar if you turned that on in Settings. The practice ends here: nothing was booked.',
    ),
  ],
}

const invite: PracticeTour = {
  id: 'invite',
  title: 'Invite people',
  summary: 'See how invite links work, up to the point of making one.',
  path: GROUP_PAGE,
  group: 'manager',
  steps: [
    intro(
      'invite people',
      'You will open the invite window on the real screen. The practice stops before a link is made.',
    ),
    click(button('Invite'), 'Open invites', 'Click <strong>Invite</strong>.'),
    look(
      button('Create invite link'),
      'Invite link',
      'In real use this makes a link that anyone can use to join for 7 days. Copy it straight away: it is shown only once. Then send it to the people you want in the group.',
    ),
    {
      ...look(
        inDialog('section[aria-labelledby="active-links"]'),
        'Links that still work',
        'Each link you made stays here until it expires. <strong>Turn off</strong> stops one early.',
      ),
      ...ifThere,
    },
    finished('You saw how inviting works. No link was made.'),
  ],
}

// --- Members -----------------------------------------------------------------

const members: PracticeTour = {
  id: 'members',
  title: 'Members and roles',
  summary: 'See who is in the group and what each role can do.',
  path: `${GROUP_PAGE}/members`,
  group: 'member',
  steps: [
    intro(
      'members and roles',
      'You will look at who is in the group. Looking changes nothing.',
    ),
    look(
      inMain('table'),
      'Members',
      'Everyone in the group, with their email, their role and the day they joined. A group holds up to 50 people.',
      above,
    ),
    {
      popover: {
        title: 'What each role can do',
        description:
          'Members read the week, and book and cancel their own events. Admins also invite people, rename the group, remove members and cancel any event. The owner can do all of that, change roles, hand the group to someone else and delete it.',
      },
    },
    finished('You looked at the members. Nothing was changed.'),
  ],
}

// --- Settings ----------------------------------------------------------------

const connectCalendar: PracticeTour = {
  id: 'connect-calendar',
  title: 'Connect a calendar',
  summary: 'See how Google or Microsoft busy times reach your schedule.',
  path: '/settings',
  steps: [
    intro(
      'connect a calendar',
      'You will look at how a Google or Microsoft calendar joins your schedule. The practice connects nothing.',
    ),
    look(
      card('Connected calendars'),
      'Connected calendars',
      'Connect Google or Microsoft and their busy times count toward your schedule. CoCalendar reads only when you are busy, never what the event is.',
      above,
    ),
    {
      popover: {
        title: 'Adding your events',
        description:
          'Once a calendar is connected, a tick box can add the events you book from then on to it, with their place and guests. One calendar at a time can do this. Disconnecting keeps the events already added there.',
      },
    },
    finished(
      'In real use you click <strong>Connect</strong> and sign in with that account. Nothing was connected.',
    ),
  ],
}

const changePassword: PracticeTour = {
  id: 'change-password',
  title: 'Change your password',
  summary: 'Fill in the password form, up to the point of saving.',
  path: '/settings',
  steps: [
    intro(
      'change your password',
      'You will fill in the password form on the real screen. Nothing you type is saved.',
    ),
    tryIt(
      pageField('currentPassword'),
      'Current password',
      'The password you sign in with now.',
    ),
    tryIt(
      pageField('newPassword'),
      'New password',
      'At least 8 characters. Type it again in the box below it.',
    ),
    look(
      button('Change password'),
      'Saving',
      'In real use you click <strong>Change password</strong>, and your other devices are signed out. The practice ends here: nothing was saved.',
    ),
  ],
}

/** The User Guide's menu, by page, in the sidebar's order. */
export const PRACTICE_GROUPS: PracticeGroup[] = [
  { title: 'My schedule', icon: CalendarClock, tours: [addEntry, readWeek] },
  { title: 'My groups', icon: UsersRound, tours: [startGroup] },
  {
    title: 'A group’s week',
    icon: CalendarRange,
    tours: [findHour, bookEvent, invite],
  },
  { title: 'Members', icon: Users, tours: [members] },
  {
    title: 'Settings',
    icon: Settings,
    tours: [connectCalendar, changePassword],
  },
]
