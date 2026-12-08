-- Starter content. Compliance items assume NYC residential buildings: confirm each applies.
insert into public.compliance_items (title, due_date, recurrence, notes, source_url) values
('HPD annual bed bug report', '2026-12-31', 'annual', 'Filing window Dec 1-31. Multiple dwellings (3+ units). HPD registration must be current. Post or give tenants the filing.', 'https://www.nyc.gov/site/hpd/services-and-information/property-owner-bulletins/november-2023.page'),
('NYC property tax installment', '2027-01-01', 'quarterly', 'Quarterly if assessed value is $250,000 or less (grace to the 15th). Above that it is semi-annual (Jan 1 and Jul 1): change to match your bills.', 'https://www.nyc.gov/site/finance/property/property-due-dates.page'),
('Annual lead paint + window guard notice to tenants', '2027-01-15', 'annual', 'Deliver in early January and keep proof of delivery. Follow up on non-responses.', 'https://www.nyc.gov/site/hpd/services-and-information/property-owner-bulletins/november-2023.page'),
('1099s to contractors', '2027-02-01', 'annual', 'Ask the accountant who needs one and what the current dollar threshold is. Collect W-9s before paying vendors.', null),
('Income tax return for the rental business', '2027-03-15', 'annual', 'Mar 15 for partnership or S corp, Apr 15 for individual. Confirm the ownership entity with the accountant.', null),
('NYC RPIE filing (income and expense statement)', '2027-06-01', 'annual', 'Confirm whether each building must file.', 'https://www.nyc.gov/rpie'),
('DHCR annual rent registration', '2027-07-31', 'annual', 'Only if any unit is rent stabilized.', null),
('HPD property registration', '2027-09-01', 'annual', '3+ units, or 1-2 units where neither owner nor immediate family lives there.', 'https://www.nyc.gov/assets/hpd/downloads/pdfs/services/overdue-violations.pdf'),
('Annual boiler inspection filing', '2026-12-31', 'annual', 'Ask whether any building has a boiler that requires it, and who the licensed inspector is.', null);

insert into public.handover_questions (sort, area, question) values
(1,'Buildings','List every building: address, number of units, who legally owns it (person or LLC).'),
(2,'Buildings','Are any units rent stabilized or rent controlled?'),
(3,'Buildings','Is each building registered with HPD? Any open violations?'),
(4,'Rent','How does each tenant pay today, and where is it deposited?'),
(5,'Rent','Who is behind? Is any tenant in a court case or served with a notice?'),
(6,'Rent','What happens when rent is late: who is contacted, when, and how?'),
(7,'Deposits','Where are security deposits held, and are they in a separate account?'),
(8,'Bills','List every recurring bill: who is paid, how much, when, autopay or manual.'),
(9,'Bills','Which bank accounts and cards are used, and who can sign?'),
(10,'Mortgage and insurance','Lenders, payment dates, maturity dates. Insurance broker, policies, renewal dates.'),
(11,'Repairs','Who do you call for plumbing, electric, heat, roof, locks, exterminator?'),
(12,'Repairs','What breaks repeatedly, building by building?'),
(13,'Taxes','Who is the accountant, and what do you send them and when?'),
(14,'Taxes and filings','Which city or state filings do you do each year, and who prepares them?'),
(15,'Leases','Where are signed leases kept? Which expire in the next 12 months?'),
(16,'Emergencies','No heat at 2 a.m.: what exactly happens?'),
(17,'Access','Where are keys, logins and passwords kept? Who else can get to them if you cannot?');
