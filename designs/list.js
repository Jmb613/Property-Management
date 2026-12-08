// id, name, one-line description, sign-in layout, navigation layout, stat layout, fonts, sign-in headline and line
const THEMES = [
 ['mono','Monochrome','Clean status list, closest to Vercel','center','top','strip',['Geist:wght@400;500;700'],'Rent and repairs, without the phone calls.','Your balance, payments and requests in one place.'],
 ['concierge','Concierge','A note from your doorman','poster','pill','list',['Cormorant+Garamond:wght@500;600','Mulish:wght@400;600'],'Welcome home.','Resident services for your building.'],
 ['brownstone','Brownstone','Your lit window in the building','split','side','grid',['Libre+Caslon+Text:wght@400;700','Source+Sans+3:wght@400;600'],'Good buildings run quietly.','Everything about your apartment, kept in order.'],
 ['blueprint','Blueprint','Tap a room on your floor plan to report it','split','top','grid',['IBM+Plex+Sans+Condensed:wght@400;600;700','IBM+Plex+Mono'],'Your building, on one sheet.','Balance, payments and repair requests.'],
 ['bank','Private Bank','Works like a banking app','split','side','strip',['Source+Serif+4:wght@400;600','Inter:wght@400;500;600'],'Your account with management.','Statements, payments and service requests.'],
 ['pocket','Pocket','Progress ring, tabs at the bottom','sheet','dock','grid',['Figtree:wght@400;600;800'],'Rent, sorted.','Check what you owe and report what is broken.'],
 ['block','Bold Blocks','Two giant buttons: Pay and Fix','poster','tiles','bento',['Archivo+Black','Space+Grotesk:wght@400;600'],'Pay. Fix. Done.','The no-nonsense tenant portal.'],
 ['swiss','Swiss','One huge number','poster','column','list',['Inter+Tight:wght@400;600;900'],'Rent. Repairs. Records.','One address for all three.'],
 ['ledger','Ledger','An old-fashioned rent book','center','top','list',['Zilla+Slab:wght@500;700','Courier+Prime:wght@400;700'],'Every dollar written down.','Your account with the building.'],
 ['aurora','Aurora','Stacked wallet cards','center','dock','bento',['Plus+Jakarta+Sans:wght@400;600;800'],'Living here just got easier.','Your home portal.'],
 ['terminal','Terminal','Plain numbered menu on an amber screen','center','top','strip',['JetBrains+Mono:wght@400;700'],'Property Hub is ready.','Sign in to open your account.'],
 ['magazine','Magazine','A magazine cover','split','pill','hero',['Playfair+Display:wght@500;800','Karla:wght@400;600'],'The art of a well-kept home.','Your apartment, your account.'],
 ['transit','Transit','Track a repair like a subway line','sheet','top','strip',['Roboto+Flex:opsz,wght@8..144,400;8..144,700'],'This stop: your home.','Transfer here for rent and repairs.'],
 ['bento','Bento','Colored tiles','split','pill','bento',['DM+Sans:opsz,wght@9..40,400;9..40,700'],'Home, in neat little boxes.','Balance, payments, repairs.'],
 ['penthouse','Penthouse','One gold dial','poster','right','hero',['Marcellus','Jost:wght@300;400;500'],'Residence services.','Private access for residents.'],
 ['civic','Civic','Three big questions, very easy','sheet','tiles','list',['Public+Sans:wght@400;600;800'],'Pay rent or ask for a repair','Sign in first. It takes one tap.'],
 ['clay','Clay','Chat with your building','center','dock','grid',['Baloo+2:wght@600;800','Nunito:wght@400;700'],'Hi, neighbor!','Let’s take care of your place.'],
 ['studio','Studio','Activity feed with a side menu','split','side','strip',['Inter:wght@400;500;600'],'Property operations, handled.','Sign in to your workspace.'],
 ['bauhaus','Bauhaus','Your month as a calendar','split','column','bento',['Jost:wght@400;600;800'],'A good home has good form.','Rent and repairs, simply arranged.'],
 ['deco','Art Deco','Pick a floor, like an elevator','center','pill','hero',['Poiret+One','Josefin+Sans:wght@300;400;600'],'The residents’ lobby','Kindly sign in.']
].map(([id,name,about,signin,nav,stats,fonts,title,sub]) => ({id,name,about,signin,nav,stats,fonts,title,sub}));
