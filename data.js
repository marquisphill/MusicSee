// Generated story + sound map. Edit text here; sound files live in sounds/<ID>.mp3
window.STORY = {
 "start": "S01_C00",
 "nodes": {
  "S01_C00": {
   "id": "S01_C00",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "9:00 PM. Docum is alone, closing the pet shop for the night.",
   "prompt": "Larry knocks on the glass at 9:01 for his weekly dog food. What does Docum do?",
   "choices": [
    {
     "label": "Let Larry in after close",
     "to": "S01_C01"
    },
    {
     "label": "Point at the CLOSED sign",
     "to": "S01_C02"
    }
   ],
   "sound": "S01_C00",
   "bars": "1–4",
   "kind": "choice"
  },
  "S01_C01": {
   "id": "S01_C01",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum lets Larry in after close.",
   "prompt": "While Docum rings him up, Larry leans in: \"Rough day? You smell like a bar.\"",
   "choices": [
    {
     "label": "Laugh it off: \"Spilled a drink at lunch\"",
     "to": "S01_C03"
    },
    {
     "label": "Own it: \"Yeah, I had a couple\"",
     "to": "S01_C04"
    }
   ],
   "sound": "S01_C01",
   "bars": "5–8",
   "kind": "choice"
  },
  "S01_C02": {
   "id": "S01_C02",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum points at the CLOSED sign.",
   "prompt": "Larry walks off. Alone, Docum grabs his jacket. The flask is in the pocket.",
   "choices": [
    {
     "label": "Take a swig",
     "to": "S01_C05"
    },
    {
     "label": "Leave it in the jacket",
     "to": "S01_C06"
    }
   ],
   "sound": "S01_C02",
   "bars": "5–8",
   "kind": "choice"
  },
  "S01_C03": {
   "id": "S01_C03",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum laughs it off: \"Spilled a drink at lunch.\"",
   "prompt": "Hogarth comes out, happy to see Larry, and invites them both to Sunday dinner.",
   "choices": [
    {
     "label": "\"I'll be there\"",
     "to": "S01_C07"
    },
    {
     "label": "\"Can't make it this week\"",
     "to": "S01_C08"
    }
   ],
   "sound": "S01_C03",
   "bars": "9–12",
   "kind": "choice"
  },
  "S01_C04": {
   "id": "S01_C04",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum owns it: \"Yeah, I had a couple.\"",
   "prompt": "Hogarth comes out. Larry changes the subject to cover for Docum. Hogarth: \"Everything okay?\"",
   "choices": [
    {
     "label": "Let Larry's cover stand: \"All good\"",
     "to": "S01_C09"
    },
    {
     "label": "Tell Hogarth: \"I've been drinking\"",
     "to": "S01_C10"
    }
   ],
   "sound": "S01_C04",
   "bars": "9–12",
   "kind": "choice"
  },
  "S01_C05": {
   "id": "S01_C05",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum takes a swig.",
   "prompt": "Hogarth comes out: \"Was that Larry knocking? You sent him away?\"",
   "choices": [
    {
     "label": "\"Rules are rules, we were closed\"",
     "to": "S01_C11"
    },
    {
     "label": "\"My bad, I'll drop his food off tomorrow\"",
     "to": "S01_C12"
    }
   ],
   "sound": "S01_C05",
   "bars": "9–12",
   "kind": "choice"
  },
  "S01_C06": {
   "id": "S01_C06",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum leaves the flask in the jacket.",
   "prompt": "Hogarth comes out, sees the spotless shop, and invites Docum to Sunday dinner.",
   "choices": [
    {
     "label": "\"I'll be there\"",
     "to": "S01_C13"
    },
    {
     "label": "\"Maybe, we'll see\"",
     "to": "S01_C14"
    }
   ],
   "sound": "S01_C06",
   "bars": "9–12",
   "kind": "choice"
  },
  "S01_C07": {
   "id": "S01_C07",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "\"I'll be there.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C07",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C08": {
   "id": "S01_C08",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "\"Can't make it this week.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C08",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C09": {
   "id": "S01_C09",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum lets Larry's cover stand: \"All good.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C09",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C10": {
   "id": "S01_C10",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum tells Hogarth: \"I've been drinking.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C10",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C11": {
   "id": "S01_C11",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "\"Rules are rules, we were closed.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C11",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C12": {
   "id": "S01_C12",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "\"My bad, I'll drop his food off tomorrow.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C12",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C13": {
   "id": "S01_C13",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "\"I'll be there.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C13",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C14": {
   "id": "S01_C14",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "\"Maybe, we'll see.\"",
   "prompt": "Hogarth offers Docum the promotion: run the shop now, and one day own it. What does Docum say? (All 8 routes meet here.)",
   "choices": [
    {
     "label": "Lie: \"I've got something else lined up\"",
     "to": "S01_C15"
    },
    {
     "label": "Truth: \"I'm scared I'll never leave\"",
     "to": "S01_C16"
    }
   ],
   "sound": "S01_C14",
   "bars": "13–16",
   "kind": "choice"
  },
  "S01_C15": {
   "id": "S01_C15",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "The lie: \"I've got something else lined up.\"",
   "prompt": "Docum walks home with the lie still in his mouth. The bar's neon is on.",
   "choices": [
    {
     "label": "Go into the bar",
     "to": "S01_C17"
    },
    {
     "label": "Walk past, look up job listings at home (make the lie true)",
     "to": "S01_C18"
    }
   ],
   "sound": "S01_C15",
   "bars": "17–20",
   "kind": "choice"
  },
  "S01_C16": {
   "id": "S01_C16",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "The truth: \"I'm scared I'll never leave.\"",
   "prompt": "Docum walks home lighter, but scared. The bar's neon is on.",
   "choices": [
    {
     "label": "Go in to celebrate",
     "to": "S01_C19"
    },
    {
     "label": "Walk home sober",
     "to": "S01_C20"
    }
   ],
   "sound": "S01_C16",
   "bars": "17–20",
   "kind": "choice"
  },
  "S01_C17": {
   "id": "S01_C17",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum goes into the bar.",
   "prompt": "Scene 1 ends. Next: Scene 2, The Dog Food Aisle.",
   "choices": [
    {
     "label": "Continue to Scene 2 ▸",
     "to": "S02_C00"
    }
   ],
   "sound": "S01_C17",
   "bars": "21–24",
   "kind": "end"
  },
  "S01_C18": {
   "id": "S01_C18",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum walks past and looks up job listings at home.",
   "prompt": "Scene 1 ends. Next: Scene 2, The Dog Food Aisle.",
   "choices": [
    {
     "label": "Continue to Scene 2 ▸",
     "to": "S02_C00"
    }
   ],
   "sound": "S01_C18",
   "bars": "21–24",
   "kind": "end"
  },
  "S01_C19": {
   "id": "S01_C19",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum goes in to celebrate.",
   "prompt": "Scene 1 ends. Next: Scene 2, The Dog Food Aisle.",
   "choices": [
    {
     "label": "Continue to Scene 2 ▸",
     "to": "S02_C00"
    }
   ],
   "sound": "S01_C19",
   "bars": "21–24",
   "kind": "end"
  },
  "S01_C20": {
   "id": "S01_C20",
   "scene": "Scene 1 · The Pet Shop",
   "picked": "Docum walks home sober.",
   "prompt": "Scene 1 ends. Next: Scene 2, The Dog Food Aisle.",
   "choices": [
    {
     "label": "Continue to Scene 2 ▸",
     "to": "S02_C00"
    }
   ],
   "sound": "S01_C20",
   "bars": "21–24",
   "kind": "end"
  },
  "S02_C00": {
   "id": "S02_C00",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Next morning. Scene 2 opens.",
   "prompt": "Hogarth and Larry walk into the aisle mid-conversation. Docum is behind the shelving.",
   "choices": [
    {
     "label": "Stay hidden and listen",
     "to": "S02_C01"
    },
    {
     "label": "Step out and say hi",
     "to": "S02_C02"
    }
   ],
   "sound": "S02_C00",
   "bars": "25–28",
   "kind": "choice"
  },
  "S02_C01": {
   "id": "S02_C01",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum stays hidden and listens.",
   "prompt": "Larry covers for Docum: \"He probably does have something lined up.\"",
   "choices": [
    {
     "label": "Keep listening",
     "to": "S02_C03"
    },
    {
     "label": "Knock over a can to break it up",
     "to": "S02_C04"
    }
   ],
   "sound": "S02_C01",
   "bars": "29–32",
   "kind": "choice"
  },
  "S02_C02": {
   "id": "S02_C02",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum steps out and says hi.",
   "prompt": "Larry grins: \"Hogarth says you're leaving us, kid?\"",
   "choices": [
    {
     "label": "Double down on the lie",
     "to": "S02_C05"
    },
    {
     "label": "\"Nothing's settled yet\"",
     "to": "S02_C06"
    }
   ],
   "sound": "S02_C02",
   "bars": "29–32",
   "kind": "choice"
  },
  "S02_C03": {
   "id": "S02_C03",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum keeps listening.",
   "prompt": "Larry asks if Hogarth would ever take the shop national. Hogarth: \"Hell no, not over my dead body.\" They laugh, and Larry glances at Docum. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Laugh along with them",
     "to": "S02_C07"
    },
    {
     "label": "Stay quiet and watch Larry",
     "to": "S02_C08"
    }
   ],
   "sound": "S02_C03",
   "bars": "33–36",
   "kind": "choice"
  },
  "S02_C04": {
   "id": "S02_C04",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum knocks over a can to break it up.",
   "prompt": "Larry asks if Hogarth would ever take the shop national. Hogarth: \"Hell no, not over my dead body.\" They laugh, and Larry glances at Docum. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Laugh along with them",
     "to": "S02_C07"
    },
    {
     "label": "Stay quiet and watch Larry",
     "to": "S02_C08"
    }
   ],
   "sound": "S02_C04",
   "bars": "33–36",
   "kind": "choice"
  },
  "S02_C05": {
   "id": "S02_C05",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum doubles down on the lie.",
   "prompt": "Larry asks if Hogarth would ever take the shop national. Hogarth: \"Hell no, not over my dead body.\" They laugh, and Larry glances at Docum. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Laugh along with them",
     "to": "S02_C07"
    },
    {
     "label": "Stay quiet and watch Larry",
     "to": "S02_C08"
    }
   ],
   "sound": "S02_C05",
   "bars": "33–36",
   "kind": "choice"
  },
  "S02_C06": {
   "id": "S02_C06",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "\"Nothing's settled yet.\"",
   "prompt": "Larry asks if Hogarth would ever take the shop national. Hogarth: \"Hell no, not over my dead body.\" They laugh, and Larry glances at Docum. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Laugh along with them",
     "to": "S02_C07"
    },
    {
     "label": "Stay quiet and watch Larry",
     "to": "S02_C08"
    }
   ],
   "sound": "S02_C06",
   "bars": "33–36",
   "kind": "choice"
  },
  "S02_C07": {
   "id": "S02_C07",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum laughs along with them.",
   "prompt": "Larry heads out pushing a pallet of dog food he never paid for.",
   "choices": [
    {
     "label": "Follow him to the parking lot",
     "to": "S02_C09"
    },
    {
     "label": "Shrug it off, get back to work",
     "to": "S02_C10"
    }
   ],
   "sound": "S02_C07",
   "bars": "37–40",
   "kind": "choice"
  },
  "S02_C08": {
   "id": "S02_C08",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum stays quiet and watches Larry.",
   "prompt": "Larry catches Docum staring and leaves fast, a pallet of dog food in tow.",
   "choices": [
    {
     "label": "Follow him to the parking lot",
     "to": "S02_C11"
    },
    {
     "label": "Write down his plate and let him go",
     "to": "S02_C12"
    }
   ],
   "sound": "S02_C08",
   "bars": "37–40",
   "kind": "choice"
  },
  "S02_C09": {
   "id": "S02_C09",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum follows him to the parking lot.",
   "prompt": "Scene 2 ends. Next: Scene 3, The Town Dump.",
   "choices": [
    {
     "label": "Continue to Scene 3 ▸",
     "to": "S03_C00"
    }
   ],
   "sound": "S02_C09",
   "bars": "41–44",
   "kind": "end"
  },
  "S02_C10": {
   "id": "S02_C10",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum shrugs it off and gets back to work.",
   "prompt": "Scene 2 ends. Next: Scene 3, The Town Dump.",
   "choices": [
    {
     "label": "Continue to Scene 3 ▸",
     "to": "S03_C00"
    }
   ],
   "sound": "S02_C10",
   "bars": "41–44",
   "kind": "end"
  },
  "S02_C11": {
   "id": "S02_C11",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum follows him to the parking lot.",
   "prompt": "Scene 2 ends. Next: Scene 3, The Town Dump.",
   "choices": [
    {
     "label": "Continue to Scene 3 ▸",
     "to": "S03_C00"
    }
   ],
   "sound": "S02_C11",
   "bars": "41–44",
   "kind": "end"
  },
  "S02_C12": {
   "id": "S02_C12",
   "scene": "Scene 2 · The Dog Food Aisle",
   "picked": "Docum writes down his plate and lets him go.",
   "prompt": "Scene 2 ends. Next: Scene 3, The Town Dump.",
   "choices": [
    {
     "label": "Continue to Scene 3 ▸",
     "to": "S03_C00"
    }
   ],
   "sound": "S02_C12",
   "bars": "41–44",
   "kind": "end"
  },
  "S03_C00": {
   "id": "S03_C00",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum arrives at the dump at dusk.",
   "prompt": "Larry is loading unopened dog food into a stranger's truck. Docum has never seen Larry buy that brand.",
   "choices": [
    {
     "label": "Confront Larry now",
     "to": "S03_C01"
    },
    {
     "label": "Hide and take a photo first",
     "to": "S03_C02"
    }
   ],
   "sound": "S03_C00",
   "bars": "45–48",
   "kind": "choice"
  },
  "S03_C01": {
   "id": "S03_C01",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum confronts Larry.",
   "prompt": "Larry: \"Money problems. One pallet, one time. It won't happen again.\"",
   "choices": [
    {
     "label": "Point at Larry's brand-new Mercedes",
     "to": "S03_C03"
    },
    {
     "label": "Pretend to believe him",
     "to": "S03_C04"
    }
   ],
   "sound": "S03_C01",
   "bars": "49–52",
   "kind": "choice"
  },
  "S03_C02": {
   "id": "S03_C02",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum hides and takes a photo.",
   "prompt": "The truck pulls away. Larry spots the light from Docum's phone.",
   "choices": [
    {
     "label": "Show him the photo",
     "to": "S03_C05"
    },
    {
     "label": "Say you didn't take anything",
     "to": "S03_C06"
    }
   ],
   "sound": "S03_C02",
   "bars": "49–52",
   "kind": "choice"
  },
  "S03_C03": {
   "id": "S03_C03",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum points at Larry's brand-new Mercedes.",
   "prompt": "Docum says he's telling Hogarth. Larry fires back: \"Then I'll tell him about your drinking.\" (All 4 routes meet here.)",
   "choices": [
    {
     "label": "\"Go for it\"",
     "to": "S03_C07"
    },
    {
     "label": "\"Fine. Deal.\"",
     "to": "S03_C08"
    }
   ],
   "sound": "S03_C03",
   "bars": "53–56",
   "kind": "choice"
  },
  "S03_C04": {
   "id": "S03_C04",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum pretends to believe him.",
   "prompt": "Docum says he's telling Hogarth. Larry fires back: \"Then I'll tell him about your drinking.\" (All 4 routes meet here.)",
   "choices": [
    {
     "label": "\"Go for it\"",
     "to": "S03_C07"
    },
    {
     "label": "\"Fine. Deal.\"",
     "to": "S03_C08"
    }
   ],
   "sound": "S03_C04",
   "bars": "53–56",
   "kind": "choice"
  },
  "S03_C05": {
   "id": "S03_C05",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum shows him the photo.",
   "prompt": "Docum says he's telling Hogarth. Larry fires back: \"Then I'll tell him about your drinking.\" (All 4 routes meet here.)",
   "choices": [
    {
     "label": "\"Go for it\"",
     "to": "S03_C07"
    },
    {
     "label": "\"Fine. Deal.\"",
     "to": "S03_C08"
    }
   ],
   "sound": "S03_C05",
   "bars": "53–56",
   "kind": "choice"
  },
  "S03_C06": {
   "id": "S03_C06",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum says he didn't take anything.",
   "prompt": "Docum says he's telling Hogarth. Larry fires back: \"Then I'll tell him about your drinking.\" (All 4 routes meet here.)",
   "choices": [
    {
     "label": "\"Go for it\"",
     "to": "S03_C07"
    },
    {
     "label": "\"Fine. Deal.\"",
     "to": "S03_C08"
    }
   ],
   "sound": "S03_C06",
   "bars": "53–56",
   "kind": "choice"
  },
  "S03_C07": {
   "id": "S03_C07",
   "scene": "Scene 3 · The Town Dump",
   "picked": "\"Go for it.\"",
   "prompt": "Larry plays his last card: \"And the lie about that other job?\" Docum turns red.",
   "choices": [
    {
     "label": "Agree to stay quiet (the pact)",
     "to": "S03_C09"
    },
    {
     "label": "Refuse, and plan to tell Hogarth yourself first",
     "to": "S03_C10"
    }
   ],
   "sound": null,
   "bars": "57–60",
   "kind": "choice"
  },
  "S03_C08": {
   "id": "S03_C08",
   "scene": "Scene 3 · The Town Dump",
   "picked": "\"Fine. Deal.\"",
   "prompt": "The pact is set: Larry's theft for Docum's drinking and the lie.",
   "choices": [
    {
     "label": "Push: \"Why are you really selling it?\"",
     "to": "S03_C11"
    },
    {
     "label": "Drop it and walk away",
     "to": "S03_C12"
    }
   ],
   "sound": null,
   "bars": "57–60",
   "kind": "choice"
  },
  "S03_C09": {
   "id": "S03_C09",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum agrees to stay quiet. The pact.",
   "prompt": "Scene 3 ends. Next: the Interlude, Larry's phone call.",
   "choices": [
    {
     "label": "Continue to the Interlude ▸",
     "to": "S04_C00"
    }
   ],
   "sound": null,
   "bars": "61–64",
   "kind": "end"
  },
  "S03_C10": {
   "id": "S03_C10",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum refuses, and plans to tell Hogarth first.",
   "prompt": "Scene 3 ends. Next: the Interlude, Larry's phone call.",
   "choices": [
    {
     "label": "Continue to the Interlude ▸",
     "to": "S04_C00"
    }
   ],
   "sound": null,
   "bars": "61–64",
   "kind": "end"
  },
  "S03_C11": {
   "id": "S03_C11",
   "scene": "Scene 3 · The Town Dump",
   "picked": "\"Why are you really selling it?\"",
   "prompt": "Scene 3 ends. Next: the Interlude, Larry's phone call.",
   "choices": [
    {
     "label": "Continue to the Interlude ▸",
     "to": "S04_C00"
    }
   ],
   "sound": null,
   "bars": "61–64",
   "kind": "end"
  },
  "S03_C12": {
   "id": "S03_C12",
   "scene": "Scene 3 · The Town Dump",
   "picked": "Docum drops it and walks away.",
   "prompt": "Scene 3 ends. Next: the Interlude, Larry's phone call.",
   "choices": [
    {
     "label": "Continue to the Interlude ▸",
     "to": "S04_C00"
    }
   ],
   "sound": null,
   "bars": "61–64",
   "kind": "end"
  },
  "S04_C00": {
   "id": "S04_C00",
   "scene": "Interlude · Larry's phone call",
   "picked": "Cutscene: Larry's phone call, part 1. No decisions here.",
   "prompt": "",
   "choices": [
    {
     "label": "Continue ▸",
     "to": "S04_C01"
    }
   ],
   "sound": "S04_C00",
   "bars": "65–68",
   "kind": "cutscene"
  },
  "S04_C01": {
   "id": "S04_C01",
   "scene": "Interlude · Larry's phone call",
   "picked": "Cutscene: Larry's phone call, part 2.",
   "prompt": "",
   "choices": [
    {
     "label": "Continue to Scene 5 ▸",
     "to": "S05_C00"
    }
   ],
   "sound": "S04_C01",
   "bars": "69–72",
   "kind": "cutscene"
  },
  "S05_C00": {
   "id": "S05_C00",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Sunday evening: Docum is late for dinner.",
   "prompt": "Docum's phone buzzes. Hogarth: \"Dinner's getting cold.\" The liquor store is on the way.",
   "choices": [
    {
     "label": "Run straight to Hogarth's",
     "to": "S05_C01"
    },
    {
     "label": "Stop for a bottle of wine (and a quick drink)",
     "to": "S05_C02"
    }
   ],
   "sound": "S05_C00",
   "bars": "73–76",
   "kind": "choice"
  },
  "S05_C01": {
   "id": "S05_C01",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum runs straight to Hogarth's.",
   "prompt": "Out of breath on the porch, Docum hears Larry through the screen door pitching \"national.\"",
   "choices": [
    {
     "label": "Listen from the porch",
     "to": "S05_C03"
    },
    {
     "label": "Walk right in",
     "to": "S05_C04"
    }
   ],
   "sound": "S05_C01",
   "bars": "77–80",
   "kind": "choice"
  },
  "S05_C02": {
   "id": "S05_C02",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum stops for a bottle of wine (and a quick drink).",
   "prompt": "Docum arrives late, smelling of liquor. Hogarth's face drops.",
   "choices": [
    {
     "label": "Apologize",
     "to": "S05_C05"
    },
    {
     "label": "Blame the traffic",
     "to": "S05_C06"
    }
   ],
   "sound": "S05_C02",
   "bars": "77–80",
   "kind": "choice"
  },
  "S05_C03": {
   "id": "S05_C03",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum listens from the porch.",
   "prompt": "Hogarth turns to Docum: \"Tell him going national is crazy.\" Larry stares at Docum, a reminder of the pact. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Back Hogarth: \"It's crazy\"",
     "to": "S05_C07"
    },
    {
     "label": "\"Maybe national isn't crazy\"",
     "to": "S05_C08"
    }
   ],
   "sound": "S05_C03",
   "bars": "81–84",
   "kind": "choice"
  },
  "S05_C04": {
   "id": "S05_C04",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum walks right in.",
   "prompt": "Hogarth turns to Docum: \"Tell him going national is crazy.\" Larry stares at Docum, a reminder of the pact. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Back Hogarth: \"It's crazy\"",
     "to": "S05_C07"
    },
    {
     "label": "\"Maybe national isn't crazy\"",
     "to": "S05_C08"
    }
   ],
   "sound": "S05_C04",
   "bars": "81–84",
   "kind": "choice"
  },
  "S05_C05": {
   "id": "S05_C05",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum apologizes.",
   "prompt": "Hogarth turns to Docum: \"Tell him going national is crazy.\" Larry stares at Docum, a reminder of the pact. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Back Hogarth: \"It's crazy\"",
     "to": "S05_C07"
    },
    {
     "label": "\"Maybe national isn't crazy\"",
     "to": "S05_C08"
    }
   ],
   "sound": "S05_C05",
   "bars": "81–84",
   "kind": "choice"
  },
  "S05_C06": {
   "id": "S05_C06",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum blames the traffic.",
   "prompt": "Hogarth turns to Docum: \"Tell him going national is crazy.\" Larry stares at Docum, a reminder of the pact. (All 4 routes meet here.)",
   "choices": [
    {
     "label": "Back Hogarth: \"It's crazy\"",
     "to": "S05_C07"
    },
    {
     "label": "\"Maybe national isn't crazy\"",
     "to": "S05_C08"
    }
   ],
   "sound": "S05_C06",
   "bars": "81–84",
   "kind": "choice"
  },
  "S05_C07": {
   "id": "S05_C07",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum backs Hogarth: \"It's crazy.\"",
   "prompt": "Larry leaves angry. Hogarth sets a plate for Marcus, his son who died six years ago.",
   "choices": [
    {
     "label": "Ask Hogarth about Marcus",
     "to": "S05_C09"
    },
    {
     "label": "Change the subject",
     "to": "S05_C10"
    }
   ],
   "sound": "S05_C07",
   "bars": "85–88",
   "kind": "choice"
  },
  "S05_C08": {
   "id": "S05_C08",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "\"Maybe national isn't crazy.\"",
   "prompt": "Hogarth goes quiet and sets a plate for Marcus. Larry smiles.",
   "choices": [
    {
     "label": "Ask Hogarth about Marcus",
     "to": "S05_C11"
    },
    {
     "label": "Leave early with Larry",
     "to": "S05_C12"
    }
   ],
   "sound": "S05_C08",
   "bars": "85–88",
   "kind": "choice"
  },
  "S05_C09": {
   "id": "S05_C09",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum asks Hogarth about Marcus.",
   "prompt": "Scene 5 ends. Scene 6, Martha's Shoot, isn't built yet. Play your whole song so far below.",
   "choices": [],
   "sound": "S05_C09",
   "bars": "89–92",
   "kind": "end"
  },
  "S05_C10": {
   "id": "S05_C10",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum changes the subject.",
   "prompt": "Scene 5 ends. Scene 6, Martha's Shoot, isn't built yet. Play your whole song so far below.",
   "choices": [],
   "sound": "S05_C10",
   "bars": "89–92",
   "kind": "end"
  },
  "S05_C11": {
   "id": "S05_C11",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum asks Hogarth about Marcus.",
   "prompt": "Scene 5 ends. Scene 6, Martha's Shoot, isn't built yet. Play your whole song so far below.",
   "choices": [],
   "sound": "S05_C11",
   "bars": "89–92",
   "kind": "end"
  },
  "S05_C12": {
   "id": "S05_C12",
   "scene": "Scene 5 · Hogarth's Porch",
   "picked": "Docum leaves early with Larry.",
   "prompt": "Scene 5 ends. Scene 6, Martha's Shoot, isn't built yet. Play your whole song so far below.",
   "choices": [],
   "sound": "S05_C12",
   "bars": "89–92",
   "kind": "end"
  }
 }
};
