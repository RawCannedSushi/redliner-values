import { ART_CONTEST_HOST, ART_CONTEST_PARTICIPANTS } from "./settings.js";
import {
  changelogAvatar,
  changelogCard,
  changelogProfile,
} from "./site-updates.js";

const media = "/event-media/redliner-art-contest";
const profile = fetch(`/api/site-updates/profiles/${ART_CONTEST_HOST.id}?v=3`, {
  signal: AbortSignal.timeout(5000),
})
  .then((response) => (response.ok ? response.json() : null))
  .catch(() => null);
const winnerAvatars = fetch("/api/events/winner-avatars", {
  signal: AbortSignal.timeout(5000),
})
  .then((response) => (response.ok ? response.json() : null))
  .catch(() => null);

function participantId(handle) {
  const username = handle.slice(1).toLowerCase();
  return Object.hasOwn(ART_CONTEST_PARTICIPANTS, username)
    ? ART_CONTEST_PARTICIPANTS[username]
    : undefined;
}

function mentionProfile(handle, id) {
  const name = handle.slice(1);
  const profile = changelogProfile({
    id,
    name,
    avatar: changelogAvatar(),
    fallbackUsername: name.toLowerCase(),
  });
  profile.trigger.textContent = handle;
  return profile;
}

function hostMessage(body) {
  const message = changelogCard({
    body: body.replace(/@\w+/g, (handle) => {
      const id = participantId(handle);
      return id ? `[${handle}](https://discord.com/users/${id})` : handle;
    }),
    author_id: ART_CONTEST_HOST.id,
    author_display_name: ART_CONTEST_HOST.displayName,
    author_username: ART_CONTEST_HOST.username,
    author_details: profile,
  });
  message.classList.add("events-message");
  for (const link of message.querySelectorAll(".site-update-text a")) {
    const handle = link.textContent;
    const id = participantId(handle);
    if (
      !handle.startsWith("@") ||
      !id ||
      link.href !== `https://discord.com/users/${id}`
    )
      continue;
    const { trigger, popout } = mentionProfile(handle, id);
    link.replaceWith(trigger);
    message.append(popout);
  }
  return message;
}

function winnerProfile(handle) {
  const id = participantId(handle);
  const { trigger, popout } = mentionProfile(handle, id);
  trigger.classList.add("events-winner-handle");
  winnerAvatars.then((avatars) => {
    const url = avatars?.[id];
    if (!url?.startsWith("https://cdn.discordapp.com/")) return;
    const avatar = document.createElement("img");
    avatar.alt = "";
    avatar.width = avatar.height = 36;
    avatar.addEventListener("error", () => avatar.remove(), { once: true });
    avatar.src = url;
    trigger.prepend(avatar);
  });
  return { trigger, popout };
}

function artwork(file, width, height, alt, featured = false) {
  const link = document.createElement("a");
  link.className = "events-artwork";
  link.href = `${media}/${file}.webp`;
  const image = document.createElement("img");
  image.alt = alt;
  image.width = width;
  image.height = height;
  image.decoding = "async";
  image.loading = featured ? "eager" : "lazy";
  image.src = link.href;
  link.append(image);
  return link;
}

document.getElementById("contest-announcement").append(
  hostMessage(`# 🏆 REDLINER art contest winners!

After looking over all the entries, even the last-minute ones, we picked our top three:

- 🥇 **First place** · @doot
- 🥈 **Second place** · @buba
- 🥉 **Third place** · @Mezera

I’d love to thank everyone for participating. It’s been incredible to motivate so many people to make artwork for this game we truly love and care for. I personally love art, and this whole contest was not only my way of giving back to the community, but also my way of rewarding the people who put in the effort and hard work. I truly think everyone here deserves all the love and praise and, most importantly, their reward.

It may not have been a huge art contest or gotten much publicity because we couldn’t host it in Redliner Dev and we were burning out, but honestly, I’m happy to see my friends participate. I even made new friends through this contest.

*Now let’s see the winners.*`),
);

const winners = [
  {
    place: "🥇 First place",
    artist: "@doot",
    art: [
      "first",
      2529,
      2048,
      "Doot’s monochrome portrait of Mohamay behind a glowing blade, framed by red weapon silhouettes.",
    ],
    body: `Now this piece is just fantastic all across the board. The unique style and stylized shading, the red guns contrasting against the rest of the artwork to make it pop without the texture being too overwhelming, and the subtle, menacing glow from Mohamay’s eye that looks like the Inheritor’s glow? Incredible work all around. I think Mohamay has a short sentence to add:

> *Dat bih gas* — **@mohamay**`,
  },
  {
    place: "🥈 Second place",
    artist: "@buba",
    art: [
      "second",
      2000,
      2496,
      "Buba’s illustration of Volmer holding glowing weapons among warm red city buildings and butterflies.",
    ],
    body: `Oh baby, this one’s fantastic. The setting is that one city map (who remembers 2v2 map names, ngl), and the warm colours and even warmer glow make the whole composition pleasant on the eyes. The main focal point, the merc **@Volmer**, is beautifully drawn (dude, you’ve got to get a pair of suit pants fitted for you, these are WAY too baggy). The selected skins match the aesthetic and vibe so well.

I picked this one because of how nicely it all flows together, with some super detailed background work. The butterflies are a nice reference to the Funeralist. Overall, I love it.`,
  },
  {
    place: "🥉 Third place",
    artist: "@Mezera",
    art: [
      "third",
      2484,
      1200,
      "Mezera’s illustration of a helmeted headhunter welding at a dim workbench between glowing monitors.",
    ],
    body: `### HELLO AND WELCOME TO REDLINER THEORY.

I’m your host, Emilis, and we’re going to dissect why I chose this one as our third pick. Going right into it, I love the direction this took. Focusing more on the world of Redliner and putting the headhunter in the spotlight instead of the merc is very unique. I don’t know how I can explain what I like without breaking down all the details, so I’ll say that I love how grounded this is in Redliner lore and how fantastic the lighting and shading are with the bold, clean art style.

If I had to critique it, I’d say the sparks and arcs coming from the welding tool could blend in more and maybe light up the safety helmet too. Other than that, I love that, in true Theorist fashion, there are Easter eggs on the monitor with the names of other Redliner players (including me).`,
  },
];

const podium = document.getElementById("contest-winners");
for (const [index, { place, artist, art, body }] of winners.entries()) {
  const result = document.createElement("article");
  result.className = "events-winner";
  const heading = document.createElement("h3");
  const rank = document.createElement("span");
  rank.textContent = place;
  const { trigger, popout } = winnerProfile(artist);
  heading.append(rank, trigger);
  result.append(
    heading,
    artwork(...art, index === 0),
    hostMessage(body),
    popout,
  );
  podium.append(result);
}

const mentions = [
  [
    "@Accelerant",
    "I love the monochrome look and especially all the flair around it, but the Dragora’s head and barrel look shrunken and a little off to me. Honorary fourth place.",
    3000,
    2020,
    "Monochrome Dragora poster with technical linework.",
  ],
  [
    "@noel",
    "Really nice overall. I love the hair. My only critique is that the mouth looks too small, but overall, great!",
    923,
    412,
    "Red and black character illustration with flowing hair.",
  ],
  [
    "@Inconcerto",
    "MMM, this one is super solid. The text matching the eye is my favourite part.",
    719,
    1280,
    "A dark figure with a glowing green eye beside matching green text.",
  ],
  [
    "@wes",
    "I fucking love this one. The detailed background is again from that one city map, and the overall Roblox-y proportions look fantastic here. Also, get some sleep, you look tired.",
    3000,
    1859,
    "Blue-lit action scene of a Roblox character in a city.",
  ],
  [
    "@2vague",
    "Emilis kills everyone and leaves. I went into detail in their DMs about what I love about this, but I’d say it gives an overall feeling of manic rage. The lines around the cross on the face remind me of an eye opening really wide, adapted to a helmet. Also, the textures are great.",
    3000,
    2995,
    "Helmeted figure in red and green beneath the words Target Eliminated.",
  ],
  [
    "@Noota",
    "This render is so fucking clean and good-looking that I had to include it. You did a great job on this.",
    2880,
    1620,
    "Red and black render of a figure surrounded by targeting interface graphics.",
  ],
];

const honourable = document.getElementById("contest-mentions");
for (const [index, [artist, body, width, height, alt]] of mentions.entries()) {
  const item = document.createElement("li");
  item.append(
    artwork(`mention-${index + 1}`, width, height, `${artist} — ${alt}`),
    hostMessage(`### ${artist}\n${body}`),
  );
  honourable.append(item);
}

const animation = document.createElement("video");
animation.className = "events-animation";
animation.controls = true;
animation.playsInline = true;
animation.preload = "none";
animation.poster = `${media}/mention-7.jpg`;
animation.src = `${media}/mention-7.mp4`;
animation.width = 1280;
animation.height = 720;
animation.setAttribute("aria-label", "Redliner art contest animation by lib");
const finalMention = document.createElement("li");
finalMention.append(
  animation,
  hostMessage(
    "### @lib\nOur final mention, who made an animation for the contest!",
  ),
);
honourable.append(finalMention);
