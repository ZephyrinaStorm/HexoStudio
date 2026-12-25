# Hexo Studio slash command reference

205 available guild-only subcommands in 20 module roots. None are deployed by default; users choose their commands per guild. Options marked (?) are optional. Permissions are checked at execution.

## Moderation (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /moderation ban | Ban a member | member, reason (?) | BanMembers |
| /moderation unban | Unban a user by ID | id, reason (?) | BanMembers |
| /moderation kick | Kick a member | member, reason (?) | KickMembers |
| /moderation mute | Timeout a member | member, minutes, reason (?) | ModerateMembers |
| /moderation unmute | Remove member timeout | member, reason (?) | ModerateMembers |
| /moderation warn | Record a warning | member, reason | ModerateMembers |
| /moderation warnings | View member warnings | member | ModerateMembers |
| /moderation clearwarns | Clear member warnings | member | ModerateMembers |
| /moderation purge | Delete recent messages | amount | ManageMessages |
| /moderation slowmode | Set current channel slowmode | seconds | ManageChannels |
| /moderation lock | Lock or unlock current channel | locked | ManageChannels |

## Giveaways (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /giveaways start | Start a timed giveaway | prize, minutes, winners | ManageGuild |
| /giveaways enter | Enter a giveaway | id | Self-service |
| /giveaways leave | Leave a giveaway | id | Self-service |
| /giveaways end | End now and draw winners | id | ManageGuild |
| /giveaways reroll | Draw replacement winners | id | ManageGuild |
| /giveaways cancel | Cancel a giveaway | id | ManageGuild |
| /giveaways list | List giveaways | — | Self-service |
| /giveaways info | Show giveaway information | id | Self-service |
| /giveaways extend | Extend giveaway duration | id, minutes | ManageGuild |
| /giveaways entries | Show entry count | id | Self-service |
| /giveaways winners | Show drawn winners | id | Self-service |

## AutoMod (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /automod enable | Enable automod | — | ManageGuild |
| /automod disable | Disable automod | — | ManageGuild |
| /automod status | Show automod configuration | — | Self-service |
| /automod mode | Set action: alert, delete, or timeout | action, channel (?) | ManageGuild |
| /automod wordadd | Block a word | word | ManageGuild |
| /automod wordremove | Remove a blocked word | word | ManageGuild |
| /automod words | View blocked words | — | ManageGuild |
| /automod links | Toggle link detection | enabled | ManageGuild |
| /automod mentions | Set maximum mentions (0 disables) | limit | ManageGuild |
| /automod spam | Set message flood threshold (0 disables) | limit | ManageGuild |
| /automod exempt | Set or clear exempt role | role (?) | ManageGuild |

## AutoRoles (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /autoroles enable | Enable autoroles | — | ManageGuild |
| /autoroles disable | Disable autoroles | — | ManageGuild |
| /autoroles status | Show autoroles configuration | — | Self-service |
| /autoroles add | Add an automatic role | role | ManageGuild |
| /autoroles remove | Remove an automatic role | role | ManageGuild |
| /autoroles list | List auto roles | — | Self-service |
| /autoroles bots | Include bot accounts | enabled | ManageGuild |
| /autoroles apply | Apply configured roles to a member | member | ManageGuild |
| /autoroles clear | Clear configured roles | — | ManageGuild |
| /autoroles test | Check assignability of configured roles | — | ManageGuild |
| /autoroles delay | Set join delay in seconds | seconds | ManageGuild |

## Reaction Roles (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /reactionroles enable | Enable reaction roles | — | ManageGuild |
| /reactionroles disable | Disable reaction roles | — | ManageGuild |
| /reactionroles status | Show reaction roles configuration | — | Self-service |
| /reactionroles add | Map an emoji on a message to a role | message, emoji, role | ManageGuild |
| /reactionroles remove | Remove a message/emoji mapping | message, emoji | ManageGuild |
| /reactionroles list | List reaction role mappings | — | Self-service |
| /reactionroles clear | Remove all mappings | — | ManageGuild |
| /reactionroles setup | Create a role selection message | text | ManageGuild |
| /reactionroles toggle | Toggle a mapped role for yourself | role | Self-service |
| /reactionroles test | Check a configured reaction mapping | message | ManageGuild |
| /reactionroles info | Show a message mapping | message | ManageGuild |

## Leveling (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /leveling enable | Enable leveling | — | ManageGuild |
| /leveling disable | Disable leveling | — | ManageGuild |
| /leveling status | Show leveling configuration | — | Self-service |
| /leveling rank | View your or another member rank | member (?) | Self-service |
| /leveling leaderboard | Show the XP leaderboard | — | Self-service |
| /leveling setxp | Set member XP | member, xp | ManageGuild |
| /leveling resetxp | Reset member XP | member | ManageGuild |
| /leveling xpconfig | Set XP per qualifying message | xp | ManageGuild |
| /leveling channel | Set the announcement or activity channel | channel | ManageGuild |
| /leveling ignore | Ignore a channel | channel | ManageGuild |
| /leveling unignore | Stop ignoring a channel | channel | ManageGuild |

## Polls (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /polls create | Create a poll with comma-separated choices | question, choices | ManageGuild |
| /polls vote | Vote for an option | id, choice | Self-service |
| /polls close | Close voting | id | ManageGuild |
| /polls results | Display vote totals | id | Self-service |
| /polls list | List polls | — | Self-service |
| /polls cancel | Cancel a poll | id | ManageGuild |
| /polls addoption | Add a choice before voting begins | id, choice | ManageGuild |
| /polls removeoption | Remove a choice before voting begins | id, choice | ManageGuild |
| /polls info | Show poll details | id | Self-service |
| /polls reopen | Reopen a closed poll | id | ManageGuild |
| /polls clear | Remove closed/cancelled poll records | — | ManageGuild |

## Temp VC (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /tempvc setup | Choose the join-to-create voice lobby | channel | ManageGuild |
| /tempvc enable | Enable temporary voice rooms | — | ManageGuild |
| /tempvc disable | Disable temporary voice rooms | — | ManageGuild |
| /tempvc status | Show temporary voice rooms configuration | — | Self-service |
| /tempvc list | List temporary rooms | — | Self-service |
| /tempvc claim | Claim an ownerless temporary room | — | Self-service |
| /tempvc rename | Rename your room | name | Self-service |
| /tempvc limit | Set room user limit | limit | Self-service |
| /tempvc lock | Prevent new joins to your room | — | Self-service |
| /tempvc unlock | Allow new joins to your room | — | Self-service |
| /tempvc delete | Delete your own temporary room | — | Self-service |

## Invite Tracker (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /invites enable | Enable invite tracking | — | ManageGuild |
| /invites disable | Disable invite tracking | — | ManageGuild |
| /invites status | Show invite tracking configuration | — | Self-service |
| /invites sync | Refresh invite usage baseline | — | ManageGuild |
| /invites invites | View tracked invites for a member | member (?) | Self-service |
| /invites leaderboard | Show invite leaderboard | — | Self-service |
| /invites info | Show known invite code details | code | ManageGuild |
| /invites reset | Reset member invite score | member | ManageGuild |
| /invites channel | Set the announcement or activity channel | channel | ManageGuild |
| /invites bonus | Set a manual invite adjustment | member, amount | ManageGuild |
| /invites removebonus | Remove a manual invite adjustment | member | ManageGuild |

## Welcomer (11)

| Command | Description | Options | Permission |
|---|---|---|---|
| /welcomer enable | Enable welcome messages | — | ManageGuild |
| /welcomer disable | Disable welcome messages | — | ManageGuild |
| /welcomer status | Show welcome messages configuration | — | Self-service |
| /welcomer channel | Set the announcement or activity channel | channel | ManageGuild |
| /welcomer message | Set welcome template | text | ManageGuild |
| /welcomer leavechannel | Set goodbye channel | channel | ManageGuild |
| /welcomer leavemessage | Set goodbye template | text | ManageGuild |
| /welcomer leaveenable | Enable goodbye messages | — | ManageGuild |
| /welcomer leavedisable | Disable goodbye messages | — | ManageGuild |
| /welcomer preview | Preview welcome embed | — | ManageGuild |
| /welcomer reset | Reset welcome configuration | — | ManageGuild |

## Question of the Day (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /qotd enable | Enable QOTD | — | ManageGuild |
| /qotd disable | Disable QOTD | — | ManageGuild |
| /qotd status | Show QOTD configuration | — | Self-service |
| /qotd channel | Set the announcement or activity channel | channel | ManageGuild |
| /qotd add | Add a discussion question | question | ManageGuild |
| /qotd remove | Remove a question by number | number | ManageGuild |
| /qotd list | List available questions | — | Self-service |
| /qotd post | Post the next question now | — | ManageGuild |
| /qotd interval | Set hours between prompts | hours | ManageGuild |
| /qotd clear | Clear question list | — | ManageGuild |

## Birthdays (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /birthdays set | Save your birthday without a birth year | month, day | Self-service |
| /birthdays remove | Remove your birthday | — | Self-service |
| /birthdays list | List opted-in birthdays | — | Self-service |
| /birthdays next | Show the next upcoming birthdays | — | Self-service |
| /birthdays channel | Set the announcement or activity channel | channel | ManageGuild |
| /birthdays enable | Enable birthday announcements | — | ManageGuild |
| /birthdays disable | Disable birthday announcements | — | ManageGuild |
| /birthdays status | Show birthday announcements configuration | — | Self-service |
| /birthdays message | Set birthday announcement text | text | ManageGuild |
| /birthdays test | Preview birthday announcement | — | ManageGuild |

## Starboard (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /starboard enable | Enable starboard | — | ManageGuild |
| /starboard disable | Disable starboard | — | ManageGuild |
| /starboard status | Show starboard configuration | — | Self-service |
| /starboard channel | Set the announcement or activity channel | channel | ManageGuild |
| /starboard threshold | Set required reactions | count | ManageGuild |
| /starboard emoji | Choose the star emoji | emoji | ManageGuild |
| /starboard ignore | Exclude a channel | channel | ManageGuild |
| /starboard unignore | Remove channel exclusion | channel | ManageGuild |
| /starboard list | List highlighted message IDs | — | Self-service |
| /starboard refresh | Re-evaluate a message in this channel | message | ManageGuild |

## Counting (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /counting enable | Enable counting | — | ManageGuild |
| /counting disable | Disable counting | — | ManageGuild |
| /counting status | Show counting configuration | — | Self-service |
| /counting channel | Set the announcement or activity channel | channel | ManageGuild |
| /counting reset | Reset current count | — | ManageGuild |
| /counting set | Set current count | number | ManageGuild |
| /counting record | Show highest count | — | Self-service |
| /counting leaderboard | Show member scores | — | Self-service |
| /counting strict | Reset count on invalid number | enabled | ManageGuild |
| /counting help | Show counting rules | — | Self-service |

## Economy & Mini games (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /economy balance | View virtual balance | member (?) | Self-service |
| /economy daily | Claim daily virtual credits | — | Self-service |
| /economy work | Earn virtual credits every hour | — | Self-service |
| /economy give | Transfer virtual credits | member, amount | Self-service |
| /economy leaderboard | Show virtual credit leaderboard | — | Self-service |
| /economy coinflip | Flip a virtual coin | — | Self-service |
| /economy roll | Roll a die | sides | Self-service |
| /economy guess | Guess a number from 1 to 5 | number | Self-service |
| /economy profile | View your virtual economy profile | — | Self-service |
| /economy reset | Reset a member virtual balance | member | ManageGuild |

## Tickets (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /tickets enable | Enable tickets | — | ManageGuild |
| /tickets disable | Disable tickets | — | ManageGuild |
| /tickets status | Show tickets configuration | — | Self-service |
| /tickets setup | Set ticket category | channel | ManageGuild |
| /tickets staff | Set ticket staff role | role | ManageGuild |
| /tickets open | Create a private support ticket | topic | Self-service |
| /tickets close | Close and delete your ticket | — | Self-service |
| /tickets adduser | Grant ticket access to a member | member | Self-service |
| /tickets removeuser | Remove a guest from this ticket | member | Self-service |
| /tickets list | List your open tickets | — | Self-service |

## YouTube Alerts (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /youtube enable | Enable alerts | — | ManageGuild |
| /youtube disable | Disable alerts | — | ManageGuild |
| /youtube status | Show alerts configuration | — | Self-service |
| /youtube channel | Set the announcement or activity channel | channel | ManageGuild |
| /youtube add | Follow a creator | creator | ManageGuild |
| /youtube remove | Stop following a creator | creator | ManageGuild |
| /youtube list | List followed creators | — | Self-service |
| /youtube test | Send a clearly labeled test alert | — | ManageGuild |
| /youtube check | Check provider for new activity | — | ManageGuild |
| /youtube message | Set announcement template | text | ManageGuild |

## Twitch Alerts (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /twitch enable | Enable alerts | — | ManageGuild |
| /twitch disable | Disable alerts | — | ManageGuild |
| /twitch status | Show alerts configuration | — | Self-service |
| /twitch channel | Set the announcement or activity channel | channel | ManageGuild |
| /twitch add | Follow a creator | creator | ManageGuild |
| /twitch remove | Stop following a creator | creator | ManageGuild |
| /twitch list | List followed creators | — | Self-service |
| /twitch test | Send a clearly labeled test alert | — | ManageGuild |
| /twitch check | Check provider for new activity | — | ManageGuild |
| /twitch message | Set announcement template | text | ManageGuild |

## Kick Alerts (10)

| Command | Description | Options | Permission |
|---|---|---|---|
| /kick enable | Enable alerts | — | ManageGuild |
| /kick disable | Disable alerts | — | ManageGuild |
| /kick status | Show alerts configuration | — | Self-service |
| /kick channel | Set the announcement or activity channel | channel | ManageGuild |
| /kick add | Follow a creator | creator | ManageGuild |
| /kick remove | Stop following a creator | creator | ManageGuild |
| /kick list | List followed creators | — | Self-service |
| /kick test | Send a clearly labeled test alert | — | ManageGuild |
| /kick check | Check provider for new activity | — | ManageGuild |
| /kick message | Set announcement template | text | ManageGuild |

## Info (5)

| Command | Description | Options | Permission |
|---|---|---|---|
| /info help | List selected commands available in this server | — | Self-service |
| /info botinfo | Show information about this bot | — | Self-service |
| /info serverinfo | Show information about this Discord server | — | Self-service |
| /info userinfo | Show basic information about a server member | member (?) | Self-service |
| /info ping | Show Discord gateway latency | — | Self-service |
