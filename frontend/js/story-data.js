/* Story content and the example assumptions behind every number.
 * All rates are EXAMPLES for teaching, not real offers. Amounts are in INR. */
(function (root) {
  "use strict";

  var ASSUME = {
    savingsRate: 0.04,     // savings account interest, per year
    inflation: 0.06,       // yearly price rise (erodes what savings can buy)
    bankLoanApr: 0.24,     // personal loan from a registered bank / NBFC
    cardApr: 0.36,         // credit card revolving balance
    lenderApr: 0.60,       // informal moneylender
    shortfallApr: 0.36,    // overdraft when the month's money runs out
    minPayment: 0.05,      // minimum monthly payment, share of debt
    lateFee: 500,          // fee when a minimum payment is missed
    penaltyRise: 0.02,     // interest-rate rise after a missed payment
  };

  var STORIES = [
    {
      id: "bonus", icon: "gift", title: "Ravi's Bonus",
      tag: "Surplus income", months: 7,
      intro: "Ravi, 24, earns \u20b928,000 a month and spends \u20b920,000 on essentials. He has \u20b915,000 saved. Today his employer pays a \u20b930,000 bonus.",
      income: [28000], essentials: 20000, cash: 15000,
      rounds: [
        { months: 1, title: "A \u20b930,000 bonus arrives", text: "It is a pleasant surprise. What does Ravi do with it?",
          choices: [
            { id: "a", label: "Buy the latest phone", fx: { cash: 0 }, lesson: "A windfall that is fully spent leaves nothing to absorb the next surprise.", after: "The phone is great. The bonus is gone and savings stay at \u20b915,000." },
            { id: "b", label: "Save half, enjoy half", fx: { cash: 15000 }, lesson: "Splitting a windfall builds a cushion and still lets you enjoy it.", after: "\u20b915,000 goes into savings and Ravi has a nice weekend away." },
            { id: "c", label: "Save all of it", smart: true, fx: { cash: 30000 }, lesson: "Saving a windfall is the fastest way to start an emergency fund.", after: "Savings jump to \u20b945,000, roughly two months of expenses." },
          ] },
        { months: 2, title: "The laptop dies", text: "Ravi needs a laptop for work. A new one costs \u20b924,000.",
          choices: [
            { id: "a", label: "Pay \u20b924,000 from savings", fx: { cash: -24000 }, lesson: "Paying cash avoids interest, but drains savings.", after: "No debt, but a big dent in savings." },
            { id: "b", label: "Put it on the credit card", fx: { debt: 24000, apr: "cardApr" }, lesson: "A card balance at 36% a year costs about \u20b9720 a month in interest on \u20b924,000.", after: "Savings are safe, but \u20b924,000 of debt now grows by about 3% every month." },
            { id: "c", label: "Buy a refurbished one for \u20b912,000", smart: true, fx: { cash: -12000 }, lesson: "Cheaper options for the same need beat both debt and a drained fund.", after: "It does the job and Ravi keeps most of his savings." },
          ] },
        { months: 2, title: "An extra \u20b98,000 is left over", text: "Ravi's month ended with \u20b98,000 more than planned.",
          choices: [
            { id: "a", label: "Spend it on a trip", fx: { cash: 0 }, lesson: "Small leftovers spent each time never add up to a safety net.", after: "A fun trip, and nothing carried forward." },
            { id: "b", label: "Pay down the card debt", smart: true, requires: "debt", fx: { payDebt: 8000 }, lesson: "Paying off 36% debt is a guaranteed 36% return, far above a 4% savings account.", after: "The debt shrinks, and so does the interest it generates." },
            { id: "c", label: "Add it to savings", smart: true, requires: "noDebt", fx: { cash: 8000 }, lesson: "Regular small top-ups compound quietly over time.", after: "Savings grow, earning a little interest." },
          ] },
        { months: 2, title: "A surprise medical bill: \u20b918,000", text: "Ravi's father needs a treatment that insurance does not cover.",
          choices: [
            { id: "a", label: "Pay from savings", smart: true, fx: { cash: -18000 }, lesson: "This is exactly what an emergency fund is for.", after: "Savings were there when needed. If they were short, the gap was borrowed at a high rate." },
            { id: "b", label: "Borrow from a moneylender", fx: { debt: 18000, apr: "lenderApr" }, lesson: "Informal loans at 60% a year can double in under 18 months if left unpaid.", after: "Money in hand today, but \u20b918,000 now grows by 5% every month." },
            { id: "c", label: "Use the credit card", fx: { debt: 18000, apr: "cardApr" }, lesson: "Cards are expensive emergency money; a fund is far cheaper.", after: "Quick, but costly at 36% a year." },
          ] },
      ],
    },
    {
      id: "urgent", icon: "heart-pulse", title: "Meena's Emergency",
      tag: "Urgent expense", months: 6,
      intro: "Meena earns \u20b922,000 and spends \u20b917,000 on essentials. She has only \u20b96,000 saved when her mother needs a \u20b940,000 procedure.",
      income: [22000], essentials: 17000, cash: 6000,
      rounds: [
        { months: 1, title: "How to fund \u20b940,000?", text: "Meena can use her \u20b96,000, but must borrow \u20b934,000. Where from?",
          choices: [
            { id: "a", label: "Bank personal loan (24% a year)", smart: true, fx: { cash: -6000, debt: 34000, apr: "bankLoanApr" }, lesson: "A registered bank loan is the cheapest of the three and has clear terms.", after: "Interest is about 2% a month on \u20b934,000." },
            { id: "b", label: "Local moneylender (60% a year)", fx: { cash: -6000, debt: 34000, apr: "lenderApr" }, lesson: "Moneylender rates are often hidden in \u2018per month\u2019 wording: 5% a month is 60% a year.", after: "Fast and no paperwork, but the debt grows 5% every month." },
            { id: "c", label: "Credit card (36% a year)", fx: { cash: -6000, debt: 34000, apr: "cardApr" }, lesson: "Cards cost more than bank loans for the same amount.", after: "Convenient, but about 3% a month." },
          ] },
        { months: 1, title: "The first repayment is due", text: "Meena has a little money after the month. What does she do?",
          choices: [
            { id: "a", label: "Pay only the minimum", fx: {}, lesson: "Paying only the minimum keeps you in debt for years.", after: "The minimum covers little more than the interest." },
            { id: "b", label: "Pay \u20b93,000 extra", smart: true, requires: "cash3000", fx: { payDebt: 3000 }, lesson: "Every extra rupee paid early cuts interest on all later months.", after: "The balance drops faster and interest follows it down." },
            { id: "c", label: "Skip this payment for Diwali shopping", fx: { miss: true }, lesson: "A missed payment triggers a late fee and a higher interest rate.", after: "A \u20b9500 late fee is added and the interest rate rises by 2 points." },
          ] },
        { months: 1, title: "Health insurance for \u20b93,000?", text: "A basic family cover costs \u20b93,000 a year.",
          choices: [
            { id: "a", label: "Buy it", smart: true, fx: { cash: -3000, flag: "insured" }, lesson: "A small premium can prevent a huge bill.", after: "The premium stings a little, but Meena is covered." },
            { id: "b", label: "Skip it", fx: {}, lesson: "Skipping insurance saves a little now and risks a lot later.", after: "\u20b93,000 saved this month." },
          ] },
        { months: 3, title: "Another hospital visit", text: "Her child needs treatment. Without insurance it costs \u20b915,000; with insurance only \u20b92,000.",
          choices: [
            { id: "a", label: "Pay from available money", smart: true, fx: function (s) { return { cash: s.flags.insured ? -2000 : -15000 }; }, lesson: "Insurance turned a \u20b915,000 shock into \u20b92,000. When money runs short, the gap is borrowed at a high rate.", after: "The bill is paid; any shortfall becomes expensive debt." },
            { id: "b", label: "Take a new moneylender loan", fx: function (s) { return { debt: s.flags.insured ? 2000 : 15000, apr: "lenderApr" }; }, lesson: "Stacking a 60% loan on top of existing debt makes a hole very hard to climb out of.", after: "The new loan raises the average interest rate on everything she owes." },
          ] },
      ],
    },
    {
      id: "season", icon: "sun", title: "Sunita's Seasonal Income",
      tag: "Seasonal dip", months: 7,
      intro: "Sunita sells cold drinks. She earns about \u20b936,000 in summer but only about \u20b912,000 in the monsoon, while essentials stay at \u20b918,000. She has \u20b95,000 saved.",
      income: [36000, 36000, 34000, 12000, 10000, 12000, 12000, 20000], essentials: 18000, cash: 5000,
      rounds: [
        { months: 1, title: "A great summer month", text: "Sales are high. How does Sunita use the good times?",
          choices: [
            { id: "a", label: "Spend on festive shopping (\u20b912,000)", fx: { cash: -12000 }, lesson: "Spending to the level of peak income is the trap of irregular earners.", after: "It felt good. The cushion for the monsoon is thinner." },
            { id: "b", label: "Keep the surplus aside", smart: true, fx: {}, lesson: "In good months, save for the lean ones: treat peak income as temporary.", after: "The extra stays in savings, ready for the monsoon." },
            { id: "c", label: "Buy a second cart (\u20b912,000)", fx: { cash: -12000, income: 2500 }, lesson: "Investments pay back slowly. If you need the cash during a dip, it is locked up.", after: "Income rises by about \u20b92,500 a month, but \u20b912,000 is tied up." },
          ] },
        { months: 2, title: "A family wedding", text: "Sunita is expected to contribute \u20b915,000.",
          choices: [
            { id: "a", label: "Pay \u20b915,000 from savings", fx: { cash: -15000 }, lesson: "Large social costs deserve a plan; they can wipe out a cushion.", after: "Savings fall sharply." },
            { id: "b", label: "Borrow from a moneylender", fx: { debt: 15000, apr: "lenderApr" }, lesson: "Borrowing for a social event at 60% a year is expensive.", after: "A nice wedding, and \u20b915,000 of 5%-a-month debt." },
            { id: "c", label: "Contribute \u20b95,000", smart: true, fx: { cash: -5000 }, lesson: "Setting a budget in advance protects you without cutting the relationship.", after: "A respectful gift that keeps finances healthy." },
          ] },
        { months: 3, title: "The monsoon begins", text: "Income falls to about \u20b912,000 against \u20b918,000 of expenses.",
          choices: [
            { id: "a", label: "Cut expenses by \u20b94,000", smart: true, fx: { essentials: -4000 }, lesson: "A planned cut is far cheaper than an unplanned loan.", after: "Tighter months, but the gap is smaller." },
            { id: "b", label: "Carry on as usual", fx: {}, lesson: "When money runs out, the gap gets borrowed at a high rate automatically.", after: "Each month the shortfall becomes debt." },
            { id: "c", label: "Take an evening part-time job", smart: true, fx: { income: 6000 }, lesson: "Smoothing income can close a seasonal gap.", after: "Extra \u20b96,000 a month covers most of the gap." },
          ] },
        { months: 1, title: "A \u20182% a month\u2019 loan offer", text: "A lender offers \u20b920,000 at \u20182% per month\u2019.",
          choices: [
            { id: "a", label: "Take it, just in case", fx: { cash: 20000, debt: 20000, apr: "bankLoanApr" }, lesson: "2% a month is 24% a year. Money kept in savings earns about 4%, so borrowing \u2018just in case\u2019 loses money.", after: "Cash is available, but the loan costs far more than savings earn." },
            { id: "b", label: "Decline", smart: true, fx: {}, lesson: "Borrow only for a need, not for comfort.", after: "No new debt." },
          ] },
      ],
    },
    {
      id: "scam", icon: "shield-alert", title: "Aman and the Fake Offers",
      tag: "Fraud awareness", months: 6,
      intro: "Aman, a student with a small part-time income of \u20b915,000, spends \u20b911,000 a month and has \u20b94,000 saved. His phone is about to get busy. This is a SIMULATION: all offers are fictional.",
      income: [15000], essentials: 11000, cash: 4000,
      rounds: [
        { months: 1, title: "\u2018Pre-approved \u20b950,000 loan!\u2019", text: "An SMS says: \u2018Pay a \u20b92,500 processing fee to release your loan now.\u2019",
          choices: [
            { id: "a", label: "Pay the \u20b92,500 fee", fx: { cash: -2500 }, lesson: "Real lenders deduct fees from the loan, they never ask for money first.", after: "The \u2018loan\u2019 never arrives and the fee is gone." },
            { id: "b", label: "Ignore and delete the message", smart: true, fx: {}, lesson: "Unrequested \u2018pre-approved\u2019 offers with upfront fees are a classic warning sign.", after: "Nothing lost." },
            { id: "c", label: "Tap the link and enter bank details", fx: { cash: -3000 }, lesson: "Never enter bank details through a link in a message.", after: "\u20b93,000 disappears from the account." },
          ] },
        { months: 1, title: "\u2018Your KYC will expire today\u2019", text: "A caller asks for the OTP \u2018to keep your account active\u2019.",
          choices: [
            { id: "a", label: "Share the OTP", fx: { cash: -4000 }, lesson: "No bank ever asks for your OTP. It is the key to your money.", after: "\u20b94,000 is withdrawn within minutes." },
            { id: "b", label: "Hang up and call the bank\u2019s official number", smart: true, fx: {}, lesson: "Verify through an official number you looked up yourself.", after: "The bank confirms there is no issue." },
          ] },
        { months: 1, title: "A real need: \u20b915,000 course fee", text: "Aman needs a loan for fees. Where does he go?",
          choices: [
            { id: "a", label: "Registered bank or NBFC loan", smart: true, fx: { debt: 15000, apr: "bankLoanApr" }, lesson: "A registered lender has transparent terms and a complaints route.", after: "Clear terms at about 2% a month." },
            { id: "b", label: "An app that needs no documents", fx: { debt: 16500, apr: "lenderApr" }, lesson: "\u2018No documents\u2019 often means hidden fees and very high interest.", after: "A \u20b91,500 fee is added up front and the rate is about 5% a month." },
            { id: "c", label: "Wait and save for it first", fx: {}, lesson: "Waiting can be cheapest, if the need can wait.", after: "No debt, but the course start is delayed." },
          ] },
        { months: 3, title: "\u2018Double your money in 30 days\u2019", text: "A friend of a friend says a scheme guarantees 100% returns on \u20b95,000.",
          choices: [
            { id: "a", label: "Invest \u20b95,000", fx: { cash: -5000 }, lesson: "Guaranteed high returns are a red flag; real investments carry risk.", after: "The scheme disappears with the money." },
            { id: "b", label: "Say no", smart: true, fx: {}, lesson: "If it sounds too good to be true, it is.", after: "Money stays safe and keeps earning a little." },
          ] },
      ],
    },
  ];

  var out = { ASSUME: ASSUME, STORIES: STORIES };
  if (typeof module !== "undefined" && module.exports) module.exports = out;
  else root.StoryData = out;
})(typeof window !== "undefined" ? window : this);
