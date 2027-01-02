# Even

This context describes a web app for people who share costs: they add what each of them paid, and it works out the payments that settle the group.

## People

**Group**:
People who share costs for one reason, such as a trip or a flat. Everything except an account belongs to one group.
_Avoid_: team, event, project

**Person**:
Somebody in a group, known there by a name. The code calls one a member. A person is not an account: somebody added by name has no account until they open the invite link and pick that name.
_Avoid_: user (an account), friend, participant

**Admin**:
A person who can also remove people, choose other admins, replace the invite link and delete the group. A group always has at least one.
_Avoid_: owner

**Invite link**:
The one secret address that lets anyone who has it join a group. Replacing it makes the old one stop working.
_Avoid_: invitation, code

**Removed**:
Said of a person who can no longer open the group. Their name, expenses and balance stay, so the sums still work and others can settle with them.
_Avoid_: deleted, left

## Money

**Entry**:
One line in a group's list: an expense or a payment. The screens say "expense" or "payment", never "entry".
_Avoid_: transaction, record

**Expense**:
Something one or several people paid for, divided between the people it was for.
_Avoid_: bill, cost

**Payment**:
Money one person gave another to settle up. Even records it and never moves money itself.
_Avoid_: settlement, transfer

**Photo**:
A picture somebody put on an expense, usually the receipt. An expense has up to five. A payment has none.
_Avoid_: attachment, image, receipt, upload

**Split**:
How an expense is divided: equally, by percent or by exact amounts.
_Avoid_: division, allocation

**Share**:
One person's part of an expense.
_Avoid_: portion, debt

**Minor unit**:
The smallest amount a currency is used in: a cent for USD, a won for KRW. Every amount is a whole number of these. The places after the point follow how people use the currency, so IDR has none.
_Avoid_: cents (as the general term), decimals

**Leftover**:
The minor units that remain after every share is rounded down. They go out one each: first to the shares that lost most to rounding, then to whoever paid, then in the order people were added.
_Avoid_: remainder, rounding error

**Balance**:
What one person is owed or owes in a group, in one currency: everything they paid minus every share they owe. Balances in different currencies are never added together.
_Avoid_: total, debt

**Even**:
A balance of zero.
_Avoid_: settled, clear

**Who pays whom**:
The payments that would make everybody even. The person who owes most pays the person who is owed most, and so on until nobody owes anything.
_Avoid_: debts, simplified debts

**Lent, borrowed**:
What one expense did to your balance on the day, shown in a list. It stays true after people settle, which "you owe" would not.
_Avoid_: you owe (for a single expense)

## History

**Change**:
A line in an expense's activity that says who added, changed, deleted or restored it, and what was different.
_Avoid_: revision, log

**Version**:
A number that goes up with every change. An edit names the version it started from, so two people editing at once cannot overwrite each other.
_Avoid_: timestamp

## Presentation

**Level**:
The yellow spirit level that balances are printed on.
_Avoid_: card, header

**Vial**:
The tube on the level, with a bubble. The bubble sits between the two lines when you are even, to the right when you are owed and to the left when you owe.
_Avoid_: progress bar, gauge
