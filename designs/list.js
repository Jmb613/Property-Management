// id, name, one-line description, sign-in layout, navigation layout, stat layout, fonts, sign-in headline and line
const THEMES = [
 ['mono','Monochrome','Crisp black and white, closest to Vercel','center','top','strip',['Geist:wght@400;500;700'],'Rent and repairs, without the phone calls.','Your balance, payments and requests in one place.'],
 ['concierge','Concierge','Doorman-building elegance in deep green and brass','poster','pill','list',['Cormorant+Garamond:wght@500;600','Mulish:wght@400;600'],'Welcome home.','Resident services for your building.'],
 ['brownstone','Brownstone','Brick, limestone and a lit window','split','side','grid',['Libre+Caslon+Text:wght@400;700','Source+Sans+3:wght@400;600'],'Good buildings run quietly.','Everything about your apartment, kept in order.'],
 ['blueprint','Blueprint','An architect’s drawing of your building','split','top','grid',['IBM+Plex+Sans+Condensed:wght@400;600;700','IBM+Plex+Mono'],'Your building, on one sheet.','Balance, payments and repair requests.'],
 ['bank','Private Bank','Navy and white, serious about money','split','side','strip',['Source+Serif+4:wght@400;600','Inter:wght@400;500;600'],'Your account with management.','Statements, payments and service requests.'],
 ['pocket','Pocket','Feels like a phone app, tabs at the bottom','sheet','dock','grid',['Figtree:wght@400;600;800'],'Rent, sorted.','Check what you owe and report what is broken.'],
 ['block','Bold Blocks','Loud color, thick outlines, hard shadows','poster','tiles','bento',['Archivo+Black','Space+Grotesk:wght@400;600'],'Pay. Fix. Done.','The no-nonsense tenant portal.'],
 ['swiss','Swiss','Huge type, strict grid, one red','poster','column','list',['Inter+Tight:wght@400;600;900'],'Rent. Repairs. Records.','One address for all three.'],
 ['ledger','Ledger','Accountant’s paper with green rows','center','top','list',['Zilla+Slab:wght@500;700','Courier+Prime:wght@400;700'],'Every dollar written down.','Your account with the building.'],
 ['aurora','Aurora','Frosted glass over color','center','dock','bento',['Plus+Jakarta+Sans:wght@400;600;800'],'Living here just got easier.','Your home portal.'],
 ['terminal','Terminal','Amber screen for people who like it plain','center','top','strip',['JetBrains+Mono:wght@400;700'],'Property Hub is ready.','Sign in to open your account.'],
 ['magazine','Magazine','Like a design-magazine spread','split','pill','hero',['Playfair+Display:wght@500;800','Karla:wght@400;600'],'The art of a well-kept home.','Your apartment, your account.'],
 ['transit','Transit','New York subway signage','sheet','top','strip',['Roboto+Flex:opsz,wght@8..144,400;8..144,700'],'This stop: your home.','Transfer here for rent and repairs.'],
 ['bento','Bento','Soft colored tiles of different sizes','split','pill','bento',['DM+Sans:opsz,wght@9..40,400;9..40,700'],'Home, in neat little boxes.','Balance, payments, repairs.'],
 ['penthouse','Penthouse','Charcoal and champagne, menu on the right','poster','right','hero',['Marcellus','Jost:wght@300;400;500'],'Residence services.','Private access for residents.'],
 ['civic','Civic','Very large and clear, for any age','sheet','tiles','list',['Public+Sans:wght@400;600;800'],'Pay rent or ask for a repair','Sign in first. It takes one tap.'],
 ['clay','Clay','Round, soft and friendly','center','dock','grid',['Baloo+2:wght@600;800','Nunito:wght@400;700'],'Hi, neighbor!','Let’s take care of your place.'],
 ['studio','Studio','Dark, compact software look','split','side','strip',['Inter:wght@400;500;600'],'Property operations, handled.','Sign in to your workspace.'],
 ['bauhaus','Bauhaus','Circles, squares and primary colors','split','column','bento',['Jost:wght@400;600;800'],'A good home has good form.','Rent and repairs, simply arranged.'],
 ['deco','Art Deco','A 1930s lobby in black and gold','center','pill','hero',['Poiret+One','Josefin+Sans:wght@300;400;600'],'The residents’ lobby','Kindly sign in.']
].map(([id,name,about,signin,nav,stats,fonts,title,sub]) => ({id,name,about,signin,nav,stats,fonts,title,sub}));
