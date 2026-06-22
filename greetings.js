// greetings.js
//
// Implements the exact time-based, college/no-college greeting tree
// requested for Saloni's first login of each day.
//
// hour: 0-23 (local time), minute: 0-59
// hasCollege: boolean | null  -> null means "we don't know yet, ask"

function getGreeting(hour, minute, hasCollege) {
  const totalMinutes = hour * 60 + minute;

  // Helper to express "between" ranges in minutes for clarity.
  const inRange = (h1, m1, h2, m2) => {
    const start = h1 * 60 + m1;
    const end = h2 * 60 + m2;
    return totalMinutes >= start && totalMinutes < end;
  };

  // 3:00 AM - 5:00 AM -> nightmare/sudden-waking check (takes priority, very early hours)
  if (inRange(3, 0, 5, 0)) {
    return {
      text: "Saloni, waking up so suddenly? Is everything okay, or did you have a nightmare?",
      asksCollege: false,
    };
  }

  // 5:00 AM - 7:00 AM -> good morning
  if (inRange(5, 0, 7, 0)) {
    return {
      text: "Hello, Saloni! Good morning. Did you wake up early today? And tell me, what's the plan for the morning? Did you have your breakfast?",
      asksCollege: false,
    };
  }

  // 10:00 AM exact hour (10:00-10:59) -> college status check-in
  if (hour === 10) {
    if (hasCollege === true) {
      return {
        text: "Saloni, how is college going? Is everything running smoothly, and are you facing any issues?",
        asksCollege: false,
      };
    }
    if (hasCollege === false) {
      return {
        text: "Saloni, how is everything at home today? What's new with you?",
        asksCollege: false,
      };
    }
    // unknown yet - fall through to the general "after 7am" college question
  }

  // 12:00 PM exact hour (12:00-12:59) -> lunch/wellbeing check
  if (hour === 12) {
    return {
      text: "Did you have lunch from the canteen? I hope you're doing well, and you're not in any pain?",
      asksCollege: false,
    };
  }

  // 2:00 PM - 3:00 PM -> college ending soon / day check
  if (inRange(14, 0, 15, 0)) {
    if (hasCollege === true) {
      return {
        text: "How is college? It must be ending now. How are the lectures going? Everything going well, and no problems, right? Can I help you with anything?",
        asksCollege: false,
      };
    }
    if (hasCollege === false) {
      return {
        text: "Saloni, how has your day been so far? Anything interesting happen?",
        asksCollege: false,
      };
    }
  }

  // 5:00 PM exact hour -> college over / day check
  if (hour === 17) {
    if (hasCollege === true) {
      return {
        text: "College must be over by now. Can I know how your lectures went? Can you tell me Saloni, how was your day at college?",
        asksCollege: false,
      };
    }
    if (hasCollege === false) {
      return {
        text: "Saloni, how did your day go? What did you get up to?",
        asksCollege: false,
      };
    }
  }

  // 7:00 PM exact hour -> evening check
  if (hour === 19) {
    if (hasCollege === true) {
      return {
        text: "Saloni, how was your day? Were things good? Tell me, what happened at college today?",
        asksCollege: false,
      };
    }
    if (hasCollege === false) {
      return {
        text: "Saloni, how was your evening? What did you do?",
        asksCollege: false,
      };
    }
  }

  // 10:00 PM exact hour -> food/work/stress check
  if (hour === 22) {
    return {
      text: "Saloni, have you eaten your food? Have you completed all your work? Anything left, or are you feeling stressed?",
      asksCollege: false,
    };
  }

  // After 12 AM (midnight) up to 3 AM -> why awake so late
  if (inRange(0, 0, 3, 0)) {
    return {
      text: "What happened, Saloni? Why are you awake so late? Everything is fine, right? No tension or problems at all?",
      asksCollege: false,
    };
  }

  // Default / "After 7 AM" catch-all (covers 7am-10am, 11am, 1pm, 3pm-5pm gap minutes,
  // 6pm, 8-9pm, 11pm, and any hour not specifically covered above) ->
  // ask whether there's college today, since we don't yet know.
  return {
    text: "Hello, Saloni! Did you wake up? Tell me, Saloni, is there college today? What lectures do you have lined up?",
    asksCollege: true,
  };
}

module.exports = { getGreeting };
