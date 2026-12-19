// Every tunable number for PortalTab lives here; the other modules only read it.
export const CONFIG = {
  channelName: "portaltab-sync", // BroadcastChannel name shared by every window of this page
  beatMs: 300,                    // how often a window broadcasts its bounds (also sent on resize)
  peerTimeoutMs: 1200,            // a peer silent for this long is gone; its edge turns back into a wall
  discoveryMs: 450,               // wait this long for peers before spawning the first ball
  ackTimeoutMs: 800,              // a handoff nobody confirms in this time comes back as a bounce
  edgeTolerance: 40,              // px gap (or overlap) between two windows that still counts as touching
  ballRadius: 22,                 // px
  spawnSpeed: 460,                // px/s for a new ball, in a random direction
  maxSpeed: 2600,                 // px/s cap for throws and launches
  launchGain: 2.2,                // click-to-launch speed = distance from ball to click × this
  pushSpeed: 180,                 // px/s added per arrow key press
  spaceBoost: 1.6,                // Space relaunches the ball at spawnSpeed × this, in a random direction
  restitution: 1,                 // speed kept after a wall bounce (1 = perfectly elastic)
  maxFrameMs: 100,                // longer frames (a background tab) are cut to this
  substepMs: 8,                   // physics step; long frames are split so a fast ball cannot skip a wall
  grabRadius: 2.2,                // pointer within ballRadius × this grabs the ball
  flickWindowMs: 90,              // pointer samples this recent decide the throw velocity
  trailLength: 14,                // remembered positions per ball for the trail (0 with reduced motion)
  measureEveryFrames: 15,         // re-read window position this often (moving a window fires no event)
  gridStep: 32,                   // px between background dots, aligned to the screen, not the window
  seenHandoffs: 64,               // handoff ids remembered to drop duplicates
  ghostMaxMs: 2000,               // the outgoing ghost is drawn at most this long after a confirmed handoff
};
