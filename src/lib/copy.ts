import { PRODUCT_CATALOG } from './constants'
import type { Analysis, OpportunityType } from './types'

/** "Atlas Manufacturing" -> "Atlas", "Blue Ridge Packaging" -> "Blue Ridge". */
export const shortName = (name: string) => {
  const parts = name.split(' ')
  return parts.length > 1 ? parts.slice(0, -1).join(' ') : name
}

const productLine = (a: Analysis) => `${a.customer.product} ${a.customer.version}`

export function whatHappened(a: Analysis): string {
  const c = a.customer
  const n = shortName(c.name)
  const maint = a.maintenanceGap ? 'have no active maintenance' : 'have active maintenance'
  switch (a.parsed.kind) {
    case 'upgrade-page':
      return `${n} visited the ${c.product} upgrade page ${a.parsed.ageDays === 1 ? 'yesterday' : 'recently'}. They are on ${c.version} and ${maint}.`
    case 'trial-download':
      return `${n} downloaded a trial of another product. They run ${productLine(a)}, ${maint}, across ${c.licenses} licenses.`
    case 'support-request':
      return `${n} requested technical assistance on ${productLine(a)}. They ${maint} on ${c.licenses} licenses.`
    case 'renewal-due':
      return `${n}'s renewal is due in ${a.parsed.daysUntilRenewal} days. They run ${productLine(a)} with ${c.licenses} licenses and ${a.maintenanceGap ? 'no active maintenance' : 'active maintenance'}.`
    case 'docs-download':
      return `${n} downloaded documentation for ${c.product}. They are on ${c.version} and ${maint}.`
    default:
      return `There has been no recent activity from ${n} on ${productLine(a)}. They ${maint} on ${c.licenses} licenses.`
  }
}

export function whyItMatters(a: Analysis): string {
  const c = a.customer
  const n = shortName(c.name)
  const latest = PRODUCT_CATALOG[c.product].latestLabel
  switch (a.opportunityType) {
    case 'Upgrade Lead':
      return `${c.version} is ${a.versionsBehind} major versions behind ${latest}, and ${c.licenses} licenses are unprotected by maintenance. An upgrade now can be bundled with a maintenance restart, which captures revenue that is not being collected today.`
    case 'Renewal':
      return `Renewal in ${a.parsed.daysUntilRenewal} days. Existing maintenance revenue on ${c.licenses} licenses is at risk if it slips. ${c.version} is also behind ${latest}, so the renewal is a natural point to move ${n} to the latest release.`
    case 'Support-to-Sale':
      return `${c.licenses} licenses have no maintenance, and ${n} is asking for help right now. Pain is the best moment to offer a maintenance plan, and ${c.version} is also behind ${latest}, so an upgrade is on the table.`
    case 'Cross-sell':
      return `${n} is current on ${productLine(a)} with active maintenance, so this is a healthy account that is evaluating another product. A trial is a strong buying signal, and ${c.licenses} licenses suggest a meaningful footprint.`
    case 'Win-back':
      return `${n} has ${c.licenses} licenses with no maintenance and no recent activity, and ${c.version} is behind ${latest}. That is a ${a.accountSize.toLowerCase()} footprint, so revenue is leaking and the account is quietly at risk of churning.`
    case 'Migrate off EOL':
      return `${c.product} has reached end-of-life, so ${n} cannot get new releases. With no maintenance and no recent activity, ${c.licenses} licenses sit on unsupported software. A migration is the only long-term path, and it is a chance to reconnect.`
    default:
      return `${n} is current with active maintenance and a small footprint (${c.licenses} licenses). There is little revenue at stake and nothing time-sensitive, so keep them warm with helpful content and no sales push.`
  }
}

/** One line for the card. */
export function whyNow(a: Analysis): string {
  const n = shortName(a.customer.name)
  switch (a.opportunityType) {
    case 'Upgrade Lead':
      return `${n} looked at the upgrade page ${a.parsed.ageDays === 1 ? 'yesterday' : 'recently'} and is ${a.versionsBehind} majors behind with no maintenance.`
    case 'Renewal':
      return `Renewal is due in ${a.parsed.daysUntilRenewal} days, and they are one release behind.`
    case 'Support-to-Sale':
      return `They asked for technical help, have no maintenance, and run ${a.customer.licenses} licenses.`
    case 'Cross-sell':
      return `They downloaded a trial of another product while current on ${a.customer.product} ${a.customer.version}.`
    case 'Win-back':
      return `${a.accountSize} account (${a.customer.licenses} licenses) with no maintenance, and gone quiet.`
    case 'Migrate off EOL':
      return `${a.customer.product} is end-of-life, they have no maintenance and no recent activity.`
    default:
      return `Current and maintained, with only a light docs signal. No urgency.`
  }
}

export interface Playbook {
  nextActionLabel: string
  primary: { title: string; detail: string }
  backup: { title: string; detail: string }
  talkTrack: string[]
}

export function playbook(a: Analysis): Playbook {
  const c = a.customer
  const n = shortName(c.name)
  const latest = PRODUCT_CATALOG[c.product].latestLabel
  const byType: Record<OpportunityType, Playbook> = {
    'Upgrade Lead': {
      nextActionLabel: `Call about the ${latest} upgrade`,
      primary: { title: `Call ${n} within 24 hours`, detail: `Offer an upgrade quote to ${latest} bundled with a maintenance restart while their interest is fresh.` },
      backup: { title: 'Email an upgrade summary and send an Instant Quote', detail: 'Use this if you cannot reach them by phone.' },
      talkTrack: [
        `"I saw your team looking at the ${c.product} upgrade options. What is driving the interest?"`,
        `"You are on ${c.version} without maintenance. Moving to ${latest} and restarting maintenance puts all ${c.licenses} licenses under support."`,
        '"I can send a bundled quote today. Is there a project date we should plan around?"',
      ],
    },
    Renewal: {
      nextActionLabel: 'Start the renewal conversation',
      primary: { title: `Contact ${n} this week to confirm the renewal`, detail: `Confirm scope for ${c.licenses} licenses and offer ${latest} as part of the renewal.` },
      backup: { title: 'Email a renewal reminder with an Instant Quote', detail: 'Send the quote so procurement can start early.' },
      talkTrack: [
        `"Your maintenance renewal is due in ${a.parsed.daysUntilRenewal} days. I wanted to make sure it is smooth."`,
        `"You are on ${c.version}. ${latest} is available, so we can include the move in the renewal."`,
        '"Who handles the purchase order on your side?"',
      ],
    },
    'Support-to-Sale': {
      nextActionLabel: 'Call back on the support request',
      primary: { title: `Resolve ${n}'s issue first, then raise maintenance`, detail: `Help them with the problem, then show how maintenance (and a move off ${c.version}) would prevent it.` },
      backup: { title: 'Email a maintenance reinstatement quote', detail: 'Send after the issue is resolved, with an Instant Quote.' },
      talkTrack: [
        '"Thanks for reaching out. Let me make sure we get your issue solved."',
        `"I noticed maintenance has lapsed on your ${c.licenses} licenses. Reinstating it gets you priority support."`,
        `"${c.version} is behind ${latest}. An upgrade may also resolve this class of issue."`,
      ],
    },
    'Cross-sell': {
      nextActionLabel: 'Follow up on the trial',
      primary: { title: `Ask ${n} about their trial goals`, detail: 'Find out what they are evaluating and offer help getting it working in their environment.' },
      backup: { title: 'Email a short trial-to-quote guide', detail: 'Make it easy to ask for pricing when they are ready.' },
      talkTrack: [
        '"I saw your team started a trial. What are you hoping to solve with it?"',
        `"It works alongside ${c.product}. Happy to walk through how they fit together."`,
        '"When the trial wraps up, I can put together a quote for the right license count."',
      ],
    },
    'Win-back': {
      nextActionLabel: 'Re-engage with a reinstatement offer',
      primary: { title: `Call the ${n} account owner`, detail: `Ask how their ${c.version} system is running and propose a health check plus maintenance reinstatement.` },
      backup: { title: 'Email a reinstatement and upgrade options overview', detail: 'Short and specific, with an Instant Quote for maintenance.' },
      talkTrack: [
        `"It has been a while. How is ${c.product} ${c.version} running for you?"`,
        `"${c.version} is a couple of releases behind ${latest}. I can show what you are missing."`,
        `"We could restart maintenance on all ${c.licenses} licenses, or look at a subscription."`,
      ],
    },
    'Migrate off EOL': {
      nextActionLabel: 'Pitch a migration path',
      primary: { title: `Call ${n} about moving off ${c.product}`, detail: 'Explain end-of-life, the risk of staying, and the supported alternative to move to.' },
      backup: { title: 'Email a short end-of-life notice', detail: 'Offer a call and a quote for the migration.' },
      talkTrack: [
        `"${c.product} has reached end-of-life, so it will not get further updates."`,
        `"Your ${c.licenses} licenses can move to a supported product. I can scope what that looks like."`,
        '"Can we set 20 minutes to look at your current setup?"',
      ],
    },
    Nurture: {
      nextActionLabel: 'Add to nurture list',
      primary: { title: `Send ${n} a helpful resource`, detail: 'Share something relevant to their docs interest. No sales push.' },
      backup: { title: 'Offer a quick check-in call next quarter', detail: 'Set a reminder and revisit when signals change.' },
      talkTrack: [
        '"I saw you grabbed the documentation. Is there anything I can help with?"',
        '"If you want to see what is new in the latest release, I can send a summary."',
      ],
    },
  }
  return byType[a.opportunityType]
}

export function emailDraft(a: Analysis, senderName: string): { subject: string; body: string } {
  const c = a.customer
  const n = shortName(c.name)
  const latest = PRODUCT_CATALOG[c.product].latestLabel
  const sign = `\n\nBest regards,\n${senderName}\nSoftware Toolbox`
  const hello = `Hello ${n} team,\n\n`
  switch (a.opportunityType) {
    case 'Upgrade Lead':
      return {
        subject: `Upgrading ${c.product} ${c.version} to ${latest}`,
        body: `${hello}I noticed your team has been looking at ${c.product} upgrade options. You are currently on ${c.version}, and ${latest} adds a lot since then.\n\nIf you restart maintenance at the same time, all ${c.licenses} of your licenses are covered with support and updates. I can put together a bundled quote today.\n\nDo you have a few minutes this week to talk through timing?${sign}`,
      }
    case 'Renewal':
      return {
        subject: `Your ${c.product} maintenance renewal`,
        body: `${hello}Your ${c.product} maintenance renewal is due in ${a.parsed.daysUntilRenewal} days, and I want to make sure it goes smoothly for your ${c.licenses} licenses.\n\nYou are on ${c.version}, and ${latest} is now available. We can include the update in the renewal. I can send a quote so your team can start the paperwork early.\n\nWho should I coordinate with on your side?${sign}`,
      }
    case 'Support-to-Sale':
      return {
        subject: `Following up on your ${c.product} support request`,
        body: `${hello}Thanks for reaching out about ${c.product}. I want to make sure you get the help you need, and I am looping in our technical team.\n\nI also noticed maintenance is not active on your ${c.licenses} licenses. Reinstating it would give you priority support and updates, and ${c.version} is behind ${latest}, so we can talk about an upgrade as well.\n\nWould a short call work this week?${sign}`,
      }
    case 'Cross-sell':
      return {
        subject: `How is your trial going?`,
        body: `${hello}I saw your team started a trial recently. I would love to hear what you are hoping to solve and help you get the most out of it.\n\nSince you already run ${c.product} ${c.version}, I can show how the two work together. When you are ready, I can put together a quote for the right number of licenses.\n\nAre you free for a quick call?${sign}`,
      }
    case 'Win-back':
      return {
        subject: `Checking in on ${c.product} ${c.version}`,
        body: `${hello}It has been a while since we connected. I wanted to check how ${c.product} ${c.version} is running for you.\n\nMaintenance is no longer active on your ${c.licenses} licenses, and ${latest} has a lot of improvements. I would be glad to walk through options to bring you back under support, including an upgrade or a subscription.\n\nCould we set up a short call?${sign}`,
      }
    case 'Migrate off EOL':
      return {
        subject: `Planning your move off ${c.product}`,
        body: `${hello}${c.product} has reached end-of-life, which means it will no longer receive updates or fixes. I wanted to reach out before that becomes a problem for your ${c.licenses} licenses.\n\nWe can walk through a migration path to a supported product and scope what it would take. Do you have 20 minutes this week?${sign}`,
      }
    default:
      return {
        subject: `Resources for ${c.product}`,
        body: `${hello}I saw you downloaded the ${c.product} documentation. If there is anything I can help with, or if you would like a summary of what is new, just let me know.${sign}`,
      }
  }
}
