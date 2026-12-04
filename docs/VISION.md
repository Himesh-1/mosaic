# Mosaic — Product Vision & Experience Architecture

## 1. The Refined Vision of Mosaic

**Mosaic** is a social platform built around shared experiences, communities, events, and people.

It combines the event discovery and ticketing experience of District, the community and collaboration experience of Discord, the social identity and content experience of Instagram, and the topic-based discussions of Reddit.

However, these should not feel like four separate applications stitched together. They should feel like different parts of one cohesive product.

**Mosaic: A social platform for discovering experiences, connecting with people, building communities, and creating things together.**

Mosaic allows people to discover events, join dedicated spaces around those events, form teams, communicate, share content, participate in discussions, and build lasting connections beyond a single event.

---

## 2. The Four Pillars of Mosaic

### A. Discover — The District Experience

Discover is where users find what's happening around them, both offline and online.

**Features:**

- Discover hackathons, college fests, concerts, workshops, meetups, conferences, competitions, and shows.
- Browse events by category, location, date, popularity, and interests.
- Search for specific events and organizers.
- View complete event details, schedules, venues, hosts, and participants.
- Register for events and manage tickets.
- Discover trending and recommended events.
- Follow organizers and receive updates about their events.

**Important:** An event listing should not be the end of the experience. Every event should have its own dedicated social space.

### B. Event Spaces — The Discord Experience

This is arguably the most important part of Mosaic.

Every event listed on Mosaic should have its own dedicated Event Space.

Imagine a hackathon called **HackIndia 2027**.

A user discovers it on Mosaic, registers, and joins its Event Space.

Inside that space, users can access:

**1. Announcements**
- Official updates from organizers.
- Important notifications and event announcements.

**2. General Discussion**
- A common chat for all participants.
- Open conversations and interactions.

**3. Channels**
- Separate discussions for different topics.
- Examples: Ideas, Technology, Resources, Help, and General.

**4. Team Formation**
- Find people with complementary skills.
- Create or join teams.
- Invite participants to collaborate.

**5. Team Spaces**
- Every team gets its own private environment.
- Private team discussions and communication.
- Shared resources and collaboration tools.

**6. Messaging**
- Direct messages between participants.
- Private group conversations.
- Share links, files, and other content.

**7. Voice Rooms**
- Join voice conversations.
- Conduct brainstorming and collaborative sessions.

**8. Resources**
- Share documents, links, images, and useful material.

**9. Schedule**
- View event timelines, deadlines, and important activities.

**10. Posts**
- Share project progress, ideas, announcements, and updates with the event community.

**Important architectural distinction:**

An event has two interconnected experiences:

- **Public Event Page:** Discovery, event details, registration, tickets, organizers, and participants.
- **Event Space:** Community interaction, announcements, channels, discussions, team formation, collaboration, and communication.

An Event Space can contain multiple teams, conversations, discussions, and collaborative activities.

Teams have their own private communication environments while remaining connected to the larger event community.

### C. Social Identity & Content — The Instagram Experience

Every Mosaic user should have a persistent social identity that exists independently of any particular event or community.

**User Profiles**

- Every user has a unique username (e.g., @himesh).
- Profile picture, bio, interests, skills, and external links.
- Followers and following.
- Posts, Reels, and shared content.
- Events attended and communities joined.
- Showcase projects, achievements, and collaborations.

**Social Content**

- Create and publish image, video, and text posts.
- Upload and share short-form vertical videos (Reels).
- Like, comment, save, and share content.
- Follow users and creators.
- Explore trending content and personalized recommendations.
- Tag people, events, and communities.
- Share content directly into an Event Space or a team.

**Messaging**

- Private one-to-one messaging.
- Group conversations.
- Share posts, Reels, and event links through messages.
- Notifications for messages, mentions, and interactions.

**Core Idea:** People shouldn't need a separate platform to maintain their social connections after an event ends.

### D. Communities & Discussions — The Reddit Experience

Not every conversation should be associated with an event.

Mosaic should also support independent, topic-based communities where people can discuss shared interests.

**Examples:**

- Artificial Intelligence
- Web Development
- Competitive Programming
- Gaming
- Startups
- Design
- College Life
- Career Guidance

**Features:**

- Create and join communities.
- Publish text, image, video, and link-based discussions.
- Comment and reply through threaded conversations.
- Upvote and downvote discussions.
- Sort by trending, newest, and popular.
- Community moderators and rules.
- Community-specific feeds and announcements.
- Search discussions and discover communities.

This gives Mosaic a place for conversations that continue independently of events.

---

## 3. How Everything Connects — The Most Important Part

This is the core of Mosaic's product architecture and user experience.

Consider the following user journey.

### Example: A User Joins a Hackathon

**Step 1: Discover an Event**

Himesh opens Mosaic and discovers HackIndia 2027 in the Discover section.

He views the event details, checks the schedule, explores the organizers, and registers.

**Step 2: Join Its Event Space**

After registering, he enters the hackathon's Event Space.

He can now see announcements, discussions, participants, available channels, and community activities.

**Step 3: Find Teammates**

He explores the participants, checks their skills and interests, and invites three people to form a team.

**Step 4: Create a Private Team Space**

The team gets its own private space containing:

- Private team chat.
- Shared resources and files.
- Team discussions.
- Collaboration activities.

The team remains connected to the main HackIndia Event Space.

**Step 5: Share the Journey**

Himesh posts updates, shares a Reel about the project, interacts with other participants, and documents the team's progress.

These updates can also appear in relevant social feeds.

**Step 6: Continue Beyond the Hackathon**

The team can continue communicating, follow each other, share projects, and participate in broader technology communities.

Their connections do not disappear when the event ends.

### The Actual Differentiator

Mosaic connects five stages of a user's experience:

**Discovery → Participation → Collaboration → Social Interaction → Lasting Connections**

An event is not just something users register for. It becomes an environment where people meet, interact, collaborate, create, and build relationships.

This continuous experience is what differentiates Mosaic.

---

## 4. Simplifying Mosaic Without Sacrificing the Vision

My strongest recommendation is to stop treating every feature as an independent product or ecosystem.

Instead, organize Mosaic around **five primary user-facing experiences**.

### 1. Discover

Everything users can explore.

- Events and shows.
- Communities.
- People and creators.
- Trending content.
- Recommended experiences.

### 2. Spaces

Everything users can participate in.

- Event Spaces.
- Community Spaces.
- Team Spaces.
- Group collaboration.
- Channels and discussions.
- Shared resources and activities.

### 3. Feed

Everything users can consume and share.

- Posts and Reels.
- Discussions.
- Community activity.
- Event updates.
- Trending and personalized content.

### 4. Messages

Everything related to private communication.

- Direct messages.
- Group chats.
- Team conversations.
- Media and content sharing.
- Message notifications.

### 5. Profile

Everything related to a user's identity.

- Personal information and username.
- Followers and following.
- Interests and skills.
- Posts and Reels.
- Events attended.
- Communities joined.
- Projects and achievements.

---

## 5. Reposition Existing Mosaic Systems as Supporting Capabilities

Existing functionality should not necessarily become a separate destination in the application.

Instead, evaluate each system as an underlying capability that supports one or more of the five primary experiences.

| Existing System | Its Role in the Simplified Mosaic |
|---|---|
| EventOS | Powers event discovery, event management, registration, and Event Spaces. |
| Creator Studio | Powers content creation, posts, and Reels. |
| GameMesh | Supports gaming communities and collaborative gaming activities. |
| Recall | Supports memories, shared experiences, and activity history. |
| TripOS | Supports group trips, itineraries, and dedicated Trip Spaces. |

The underlying capabilities can remain powerful without forcing users to understand a complicated collection of independent systems.

---

## 6. The Overall Product Experience

Mosaic should feel like one interconnected social platform, not a collection of unrelated modules.

The five primary destinations should provide a simple navigation structure:

| Destination | Primary Purpose |
|---|---|
| Discover | Find events, communities, people, and experiences. |
| Spaces | Participate in events, communities, and collaborative groups. |
| Feed | Explore and share social content and discussions. |
| Messages | Communicate privately with people and groups. |
| Profile | Manage identity, connections, content, and achievements. |

All five destinations should be interconnected.

For example:

- Discovering an event should lead naturally to its Event Space.
- Joining an Event Space should make it easy to find teammates and connect with participants.
- Team collaboration should generate opportunities to share progress on the Feed.
- Feed interactions should lead users to profiles, communities, and events.
- Messages should make it easy to continue conversations outside public spaces.
- Profiles should showcase a user's participation, projects, achievements, and social connections.

**The ultimate vision:**

Mosaic should be a place where people don't just discover events, join communities, or consume content.

They discover something interesting, meet people, become part of a community, collaborate on ideas, share experiences, and build connections that last.

**One platform. Connected experiences. Lasting connections.**