const db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY);
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const SEEN_KEY = userId => `new-restaurants-seen-${userId}`;
let restaurants = [], history = [], pendingRemovals = [], game = {}, activeGame = null, visitTargetId = null;
let currentUser = null, coupleId = null, playerName = null, realtimeChannel = null, authMode = 'signin', selectedLogin = 'Spencer';
const LOGIN_EMAILS = {Spencer:'spencerwoo4@gmail.com',Becca:'beccadriever@gmail.com'};
const AUTH_REDIRECT_URL = 'https://woocarestaurantchooser.fyi';
const CUISINES = ['American','Burmese','Chinese','Ethiopian','Filipino','French','Indian','Italian','Japanese','Korean','Mediterranean','Mexican','Puerto Rican','Scandinavian','Seafood','Thai','Vietnamese','Other'].sort((a,b) => a.localeCompare(b));
const NEIGHBORHOODS = {
  Manhattan: [
    'Inwood','Washington Heights (North)','Washington Heights (South)','Hamilton Heights-Sugar Hill','Manhattanville-West Harlem','Morningside Heights','Harlem (North)','Harlem (South)','East Harlem (North)','East Harlem (South)','Upper West Side-Manhattan Valley','Upper West Side (Central)','Upper West Side-Lincoln Square','Upper East Side-Yorkville','Upper East Side-Carnegie Hill','Upper East Side-Lenox Hill-Roosevelt Island',"Hell's Kitchen",'Midtown-Times Square','East Midtown-Turtle Bay','Chelsea-Hudson Yards','Midtown South-Flatiron-Union Square','Murray Hill-Kips Bay','Gramercy','West Village','Greenwich Village','Stuyvesant Town-Peter Cooper Village','East Village','SoHo-Little Italy-Hudson Square','Tribeca-Civic Center','Lower East Side','Chinatown-Two Bridges','Financial District-Battery Park City'
  ],
  Brooklyn: [
    'Greenpoint','Williamsburg','East Williamsburg','South Williamsburg','Bushwick (West)','Bushwick (East)','Bedford-Stuyvesant (West)','Bedford-Stuyvesant (East)','Clinton Hill','Fort Greene','Downtown Brooklyn-DUMBO-Boerum Hill','Brooklyn Heights','Carroll Gardens-Cobble Hill-Gowanus-Red Hook','Prospect Heights','Park Slope','Windsor Terrace-South Slope','Sunset Park (West)','Sunset Park (Central)','Sunset Park (East)-Borough Park (West)','Borough Park','Kensington','Flatbush','Flatbush (West)-Ditmas Park-Parkville','East Flatbush-Erasmus','East Flatbush-Farragut','East Flatbush-Rugby','Prospect Lefferts Gardens-Wingate','Crown Heights (North)','Crown Heights (South)','Ocean Hill','Brownsville','East New York (North)','East New York-City Line','East New York-New Lots','Cypress Hills','Canarsie','Flatlands','Midwood','Mapleton-Midwood (West)','Bensonhurst','Bath Beach','Gravesend','Gravesend (West)','Gravesend (South)','Madison','Marine Park-Mill Basin-Bergen Beach','Sheepshead Bay-Manhattan Beach-Gerritsen Beach','Brighton Beach','Coney Island-Sea Gate','Bay Ridge','Dyker Heights','Sunset Park','Marine Park','Mill Basin','Bergen Beach'
  ],
  Queens: [
    'College Point','Whitestone-Beechhurst','Bay Terrace-Clearview','Bayside','Douglaston-Little Neck','Glen Oaks-Floral Park-New Hyde Park','Murray Hill-Broadway Flushing','Flushing-Willets Point','East Flushing','Auburndale','Fresh Meadows-Utopia','Oakland Gardens-Hollis Hills','Bellerose','Queens Village','Hollis','Jamaica Estates-Holliswood','Jamaica Hills-Briarwood','Jamaica','Pomonok-Electchester-Hillcrest','Kew Gardens Hills','Forest Hills','Rego Park','Elmhurst','East Elmhurst','Jackson Heights','North Corona','Corona','Woodside','Sunnyside','Long Island City-Hunters Point','Astoria (North)-Ditmars-Steinway','Astoria (Central)','Astoria (East)-Woodside (North)','Old Astoria-Hallets Point','Queensbridge-Ravenswood-Dutch Kills','Maspeth','Middle Village','Glendale','Ridgewood','Richmond Hill','South Richmond Hill','Woodhaven','Ozone Park (North)','Ozone Park','South Ozone Park','South Jamaica','St. Albans','Cambria Heights','Laurelton','Springfield Gardens (North)-Rochdale Village','Springfield Gardens (South)-Brookville','Rosedale','Baisley Park','Howard Beach-Lindenwood','Breezy Point-Belle Harbor-Rockaway Park-Broad Channel','Far Rockaway-Bayswater','Rockaway Beach-Arverne-Edgemere'
  ],
  'Common neighborhood names': ['Chinatown','LES','SoHo','TriBeCa','Flatiron','Chelsea','Upper East Side','Upper West Side','Other']
};

function esc(value = '') { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
function toast(message) { const element = $('#toast'); element.textContent = message; element.classList.add('show'); setTimeout(() => element.classList.remove('show'), 2600); }
async function sendEmailNotification(type, id) {
  try {
    const { error } = await db.functions.invoke('email-notifications', { body: { type, id } });
    if (error) console.warn('Email notification was not sent:', error.message);
  } catch (error) { console.warn('Email notification was not sent:', error); }
}
function ago(date) { if (!date) return 'Not yet visited'; const days = Math.floor((Date.now() - new Date(`${date}T00:00:00`)) / 86400000); if (days < 1) return 'Visited today'; if (days < 30) return `Visited ${days} days ago`; const months = Math.floor(days / 30); if (months < 12) return `Visited ${months} month${months === 1 ? '' : 's'} ago`; const years = Math.floor(months / 12); return `Visited ${years} year${years === 1 ? '' : 's'} ago`; }
function card(restaurant, options = {}) {
  const removal = options.removalRequest;
  const removalPending = pendingRemovals.some(request => request.restaurant_id === restaurant.id);
  const approvalDirection = options.pending ? (restaurant.addedBy === playerName ? 'outgoing-request' : 'incoming-request') : '';
  const approvalStatus = options.pending ? restaurant.addedBy === playerName
    ? `<div class="card-foot">You sent this · awaiting approval</div>`
    : `<div class="card-foot">${esc(restaurant.addedBy)} sent this · needs your approval</div><div class="card-foot"><button class="approve" data-approve="${restaurant.id}">Approve</button><button class="reject" data-reject="${restaurant.id}">Pass</button></div>` : '';
  const status = removal ? `<div class="card-foot">${esc(removal.requestedBy)} requested removal${removal.requestedBy === playerName ? ' · awaiting approval' : ' · needs your approval'}</div>${removal.requestedBy === playerName ? '' : `<div class="card-foot"><button class="approve" data-removal-approve="${removal.id}">Approve removal</button><button class="reject" data-removal-reject="${removal.id}">Keep restaurant</button></div>`}` : options.pending ? approvalStatus : `<div class="card-foot"><span>${ago(restaurant.visited)}</span>${options.game ? '' : `<button data-visit="${restaurant.id}">Log visit +</button>${removalPending ? '<span>Removal pending</span>' : `<button class="reject" data-request-removal="${restaurant.id}">Remove</button>`}`}</div>${restaurant.note ? `<div class="meta note">${esc(restaurant.note)}</div>` : ''}`;
  return `<article class="restaurant-card ${approvalDirection} ${options.game ? 'game-card' : ''} ${options.selected ? 'selected' : ''}" ${options.game ? `data-game-id="${restaurant.id}" role="button" tabindex="0" aria-pressed="${options.selected ? 'true' : 'false'}"` : ''}><div class="card-body"><div class="card-title"><h3>${esc(restaurant.name)}</h3></div><div class="meta">${esc(restaurant.cuisine)} · ${esc(restaurant.neighborhood)}</div><div class="tags"><span class="tag">${esc(restaurant.style)}</span><span class="tag">${restaurant.outdoor === 'both' ? 'Indoor + outdoor' : restaurant.outdoor === 'outdoor' ? 'Outdoor' : 'Indoor'}</span><span class="tag">${esc(restaurant.timing || 'Reservation')}</span></div>${status}</div></article>`;
}
function renderHistory() {
  const counts = restaurants.filter(item => item.removedCount).sort((a,b) => b.removedCount - a.removedCount);
  $('#history-empty').style.display = history.length ? 'none' : 'block';
  $('#history-games').innerHTML = history.length ? `${counts.length ? `<section class="history-section"><h2>Most removed</h2><div class="history-counts">${counts.map(item => `<article class="history-count"><strong>${esc(item.name)}</strong><span>${item.removedCount}×</span><small>You ${item.removedBy?.You || 0} · Becca ${item.removedBy?.Becca || 0}</small></article>`).join('')}</div></section>` : ''}<section class="history-section"><h2>Games</h2><div class="history-list">${history.map(item => `<article class="history-entry"><div class="history-date">${new Date(item.playedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</div><h3>${esc(item.winner.name)}</h3><div class="meta">${esc(item.winner.cuisine)} · ${esc(item.winner.neighborhood)}</div><div class="history-removed">${(item.removed || []).map(removed => `${esc(removed.name)} · ${esc(removed.player)} removed`).join('<br>')}</div></article>`).join('')}</div></section>` : '';
}
function render() {
  const approved = restaurants.filter(item => item.approved), pending = restaurants.filter(item => !item.approved);
  const lastSeen = Number(localStorage.getItem(SEEN_KEY(currentUser.id)) || 0);
  const newCount = restaurants.filter(item => item.createdAt && item.createdAt > lastSeen).length;
  $('#nav-count').textContent = newCount; $('#nav-count').hidden = !newCount;
  const cuisineSelect = $('#cuisine-filter'), neighborhoodSelect = $('#neighborhood-filter');
  const previousCuisine = cuisineSelect.value, previousNeighborhood = neighborhoodSelect.value;
  const cuisines = [...new Set(approved.map(item => item.cuisine))].sort((a,b) => a.localeCompare(b));
  const neighborhoods = [...new Set(approved.map(item => item.neighborhood))].sort((a,b) => a.localeCompare(b));
  cuisineSelect.innerHTML = '<option value="">All cuisines</option>' + cuisines.map(value => `<option>${esc(value)}</option>`).join('');
  neighborhoodSelect.innerHTML = '<option value="">All neighborhoods</option>' + neighborhoods.map(value => `<option>${esc(value)}</option>`).join('');
  cuisineSelect.value = cuisines.includes(previousCuisine) ? previousCuisine : '';
  neighborhoodSelect.value = neighborhoods.includes(previousNeighborhood) ? previousNeighborhood : '';
  const query = ($('#search-input')?.value || '').trim().toLocaleLowerCase(), cuisine = cuisineSelect.value, neighborhood = neighborhoodSelect.value, timing = $('#timing-filter').value, sortBy = $('#sort-select').value;
  const visible = approved.filter(item => (!query || item.name.toLocaleLowerCase().includes(query)) && (!cuisine || item.cuisine === cuisine) && (!neighborhood || item.neighborhood === neighborhood) && (!timing || item.timing === timing)).sort((a,b) => a[sortBy].localeCompare(b[sortBy]) || a.name.localeCompare(b.name));
  $('#collection-grid').innerHTML = visible.map(item => card(item)).join('') || '<div class="empty-state"><h3>No restaurants found</h3></div>';
  const removalCards = pendingRemovals.map(request => {
    const item = restaurants.find(restaurant => restaurant.id === request.restaurant_id) || {id:request.restaurant_id,name:request.restaurant_name,cuisine:request.cuisine,neighborhood:request.neighborhood,style:request.style,outdoor:request.outdoor,visited:null};
    const outgoing = request.requestedBy === playerName;
    const actions = outgoing ? '<div class="card-foot">Awaiting partner approval</div>' : `<div class="card-foot"><button class="approve" data-removal-approve="${request.id}">Approve removal</button><button class="reject" data-removal-reject="${request.id}">Keep restaurant</button></div>`;
    return `<article class="restaurant-card ${outgoing ? 'outgoing-request' : 'incoming-request'}"><div class="card-body"><div class="card-title"><h3>${esc(item.name)}</h3></div><div class="meta">${esc(item.cuisine)} · ${esc(item.neighborhood)}</div><div class="card-foot">${outgoing ? 'You requested removal' : `${esc(request.requestedBy)} requested removal`}</div>${actions}</div></article>`;
  });
  $('#pending-grid').innerHTML = [...pending.map(item => card(item, {pending:true})),...removalCards].join(''); $('#pending-empty').style.display = pending.length || pendingRemovals.length ? 'none' : 'block';
  renderHistory();
}
function updateActiveGameButton() {
  $('#resume-game').hidden = !activeGame;
}
async function loadSharedData() {
  const [restaurantResult, gameResult, memberResult, removalResult] = await Promise.all([
    db.from('restaurants').select('*').eq('couple_id', coupleId).order('created_at', {ascending:false}),
    db.from('games').select('*').eq('couple_id', coupleId).order('played_at', {ascending:false}),
    db.from('couple_members').select('user_id,player_name').eq('couple_id', coupleId),
    db.from('restaurant_removal_requests').select('*').eq('couple_id',coupleId).eq('status','pending').order('created_at',{ascending:false})
  ]);
  const error = restaurantResult.error || gameResult.error || memberResult.error || removalResult.error;
  if (error) { toast(`Could not sync: ${error.message}`); return; }
  const players = Object.fromEntries(memberResult.data.map(member => [member.user_id, member.player_name]));
  restaurants = restaurantResult.data.map(item => ({id:item.id,name:item.name,cuisine:item.cuisine,neighborhood:item.neighborhood,style:item.style,outdoor:item.outdoor,timing:item.timing || 'Reservation',distance:item.distance,note:item.note,visited:item.visited,approved:item.approved,addedBy:players[item.added_by] || 'Partner',createdAt:new Date(item.created_at).getTime()}));
  pendingRemovals = removalResult.data.map(item => ({...item,requestedBy:players[item.requested_by] || 'Partner'}));
  history = gameResult.data.map(item => ({playedAt:item.played_at,winner:{id:item.winner_restaurant_id,name:item.winner_name,cuisine:item.winner_cuisine,neighborhood:item.winner_neighborhood},removed:item.removed || []}));
  const removedCounts = new Map();
  for (const entry of history) for (const removed of entry.removed) {
    const count = removedCounts.get(removed.restaurantId) || {total:0,by:{}}; count.total++; count.by[removed.player] = (count.by[removed.player] || 0) + 1; removedCounts.set(removed.restaurantId,count);
  }
  for (const item of restaurants) { const count = removedCounts.get(item.id); item.removedCount = count?.total || 0; item.removedBy = count?.by || {}; }
  render();
}
function showView(name) {
  $$('.view').forEach(item => item.classList.remove('active-view')); $(`#${name}-view`).classList.add('active-view');
  $$('.icon-button').forEach(item => item.classList.toggle('active', item.dataset.view === name));
  if (name === 'collection') { localStorage.setItem(SEEN_KEY(currentUser.id), String(Date.now())); render(); }
  if (name === 'history') renderHistory(); window.scrollTo(0,0);
}
function showAuth() {
  currentUser = null; coupleId = null; playerName = null;
  if (realtimeChannel) db.removeChannel(realtimeChannel); realtimeChannel = null;
  $('#app-header').hidden = true;
  $$('.view').forEach(item => item.classList.remove('active-view')); $('#auth-view').classList.add('active-view');
  $('#auth-form').hidden = false; $('#create-password').hidden = false; $('#forgot-password').hidden = false; setAuthMode('signin'); $('#auth-message').textContent = '';
}
function renderLoginChoice() {
  $('#login-email').textContent = LOGIN_EMAILS[selectedLogin];
  $$('.login-player').forEach(button => { const active = button.dataset.login === selectedLogin; button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active)); });
}
function setAuthMode(mode) {
  authMode = mode;
  const recovery = mode === 'update-password';
  $('#password-label').firstChild.textContent = recovery ? 'New password' : 'Password';
  $('#auth-form [name=password]').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
  $('#auth-submit').textContent = mode === 'signin' ? 'Sign in' : recovery ? 'Save new password' : 'Create password';
  $('#create-password').hidden = mode !== 'signin'; $('#forgot-password').hidden = mode !== 'signin';
  $('#auth-message').textContent = '';
}
function showPasswordRecovery() {
  currentUser = null; coupleId = null; playerName = null;
  $('#app-header').hidden = true; $$('.view').forEach(item => item.classList.remove('active-view')); $('#auth-view').classList.add('active-view');
  $('#auth-form').hidden = false; setAuthMode('update-password');
}
function populateRestaurantOptions() {
  $('#cuisine-options').innerHTML = '<option value="">Choose…</option>' + CUISINES.map(value => `<option>${esc(value)}</option>`).join('');
  const neighborhoods = [...new Set(Object.values(NEIGHBORHOODS).flat())].sort((a,b) => a.localeCompare(b));
  $('#neighborhood-options').innerHTML = '<option value="">Choose…</option>' + neighborhoods.map(value => `<option>${esc(value)}</option>`).join('');
}
async function openCouple(data) {
  coupleId = data.couple_id; playerName = data.player_name;
  $('#account-email').textContent = currentUser.email;
  $('#app-header').hidden = false; showView('home'); await loadSharedData();
  if (!realtimeChannel) realtimeChannel = db.channel(`couple-${coupleId}`).on('postgres_changes',{event:'*',schema:'public',table:'restaurants',filter:`couple_id=eq.${coupleId}`},loadSharedData).on('postgres_changes',{event:'*',schema:'public',table:'restaurant_removal_requests',filter:`couple_id=eq.${coupleId}`},loadSharedData).on('postgres_changes',{event:'INSERT',schema:'public',table:'games',filter:`couple_id=eq.${coupleId}`},loadSharedData).on('postgres_changes',{event:'*',schema:'public',table:'game_sessions',filter:`couple_id=eq.${coupleId}`},event => handleGameSession(event.new)).subscribe();
  await syncActiveGame();
  const requestedView = new URLSearchParams(location.search).get('view');
  if (requestedView === 'pending') showView('pending');
  else if (requestedView === 'game' && activeGame) await handleGameSession(activeGame);
  if (requestedView) window.history.replaceState({}, '', location.pathname);
}
function mapGameSession(row) { return {id:row.id,starterName:row.starter_name,currentPlayer:row.current_player,round:Number(row.round),candidates:row.candidates,removed:row.removed||[],status:row.status,winner:row.winner,selected:[]}; }
async function handleGameSession(row) {
  if (!row?.id) return;
  if (row.status === 'completed') { activeGame = null; updateActiveGameButton(); if (row.winner) { game=mapGameSession(row); showView('game'); renderWinner(row.winner); } return; }
  if (row.status !== 'in_progress') return;
  activeGame = mapGameSession(row); updateActiveGameButton();
  game = mapGameSession(row);
  if (row.current_player === playerName) { showView('game'); showRound(); }
  else if (row.started_by === currentUser.id || game.id === row.id) { showView('game'); showWaiting(row.current_player); }
}
async function syncActiveGame() {
  const {data,error} = await db.from('game_sessions').select('*').eq('couple_id',coupleId).eq('status','in_progress').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if (error) { toast(error.message); return; }
  if (data) await handleGameSession(data);
  else { activeGame = null; updateActiveGameButton(); }
}
function showWaiting(nextPlayer) {
  $('#game-kicker').textContent = 'GAME IN PROGRESS';
  $('#game-content').innerHTML = `<h1>Waiting for ${esc(nextPlayer)}</h1><p class="game-subtitle">Your turn will appear here.</p><button class="button secondary" id="leave-game">Back to tonight</button>`;
  $('#leave-game').onclick = () => showView('home');
}
async function enterAccount(user) {
  if (currentUser?.id === user.id && coupleId) return;
  currentUser = user;
  const {data,error} = await db.rpc('ensure_shared_table');
  if (error) { showAuth(); $('#auth-message').textContent = error.message; return; }
  await openCouple(data[0]);
}
async function boot() {
  populateRestaurantOptions();
  const {data:{session}} = await db.auth.getSession();
  const isRecovery = window.location.hash.includes('type=recovery');
  if (isRecovery) showPasswordRecovery(); else if (session?.user) await enterAccount(session.user); else showAuth();
  db.auth.onAuthStateChange((event,session) => { if (event === 'PASSWORD_RECOVERY') { showPasswordRecovery(); return; } if (session?.user) setTimeout(() => enterAccount(session.user),0); else showAuth(); });
}

$$('.login-player').forEach(button => button.onclick = () => { selectedLogin = button.dataset.login; renderLoginChoice(); $('#auth-message').textContent = ''; });
$('#create-password').onclick = () => setAuthMode('signup');
$('#forgot-password').onclick = async () => {
  $('#auth-message').textContent = 'Sending recovery email…';
  const {error} = await db.auth.resetPasswordForEmail(LOGIN_EMAILS[selectedLogin],{redirectTo:AUTH_REDIRECT_URL});
  $('#auth-message').textContent = error ? error.message : 'If an account exists, a password reset link is on its way.';
};
$('#auth-form').onsubmit = async event => {
  event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget)); $('#auth-message').textContent = authMode === 'signin' ? 'Signing in…' : authMode === 'signup' ? 'Creating password…' : 'Saving password…';
  if (authMode === 'update-password') {
    const {error} = await db.auth.updateUser({password:form.password});
    if (error) { $('#auth-message').textContent = error.message; return; }
    await db.auth.signOut(); showAuth(); $('#auth-message').textContent = 'Password updated. Sign in with your new password.'; return;
  }
  const email = LOGIN_EMAILS[selectedLogin];
  const result = authMode === 'signin' ? await db.auth.signInWithPassword({email,password:form.password}) : await db.auth.signUp({email,password:form.password,options:{emailRedirectTo:AUTH_REDIRECT_URL}});
  if (result.error) { $('#auth-message').textContent = result.error.message; return; }
  if (result.data.session?.user) await enterAccount(result.data.session.user);
  else if (authMode === 'signup' && result.data.user && result.data.user.identities?.length === 0) {
    const {error:resetError} = await db.auth.resetPasswordForEmail(email,{redirectTo:AUTH_REDIRECT_URL});
    $('#auth-message').textContent = resetError ? resetError.message : 'This login is already confirmed. A password setup link is on its way. Check your inbox and spam folder.';
  } else $('#auth-message').textContent = 'Check that email to confirm your password, then sign in.';
};
$('#sign-out').onclick = async () => { const {error} = await db.auth.signOut(); if (error) toast(error.message); };
$('#send-test-email').onclick = async () => {
  if (!window.confirm('Send one test email to each player in your shared table?')) return;
  const button = $('#send-test-email'), status = $('#email-test-status');
  button.disabled = true; status.textContent = 'Sending test emails…';
  const {error} = await db.functions.invoke('email-notifications', {body:{type:'test_email',id:crypto.randomUUID()}});
  button.disabled = false;
  let detail = error?.message;
  if (error?.context instanceof Response) {
    try { detail = (await error.context.json()).error || detail; } catch {}
  }
  status.textContent = error ? `Could not send test emails: ${detail}` : 'Test emails sent to both players.';
};

$$('.icon-button').forEach(button => button.onclick = () => showView(button.dataset.view));
$$('.link-button').forEach(button => button.onclick = () => showView(button.dataset.view));
$('#open-submit').onclick = $('#collection-add').onclick = () => { $('#restaurant-form').reset(); $('#modal').classList.add('open'); };
$('#close-modal').onclick = () => $('#modal').classList.remove('open');
$('#modal').onclick = event => { if (event.target.id === 'modal') $('#modal').classList.remove('open'); };
$('#search-input').oninput = render; $('#cuisine-filter').onchange = render; $('#neighborhood-filter').onchange = render; $('#timing-filter').onchange = render; $('#sort-select').onchange = render;
$('#toggle-sort').onclick = () => { const options = $('#sort-options'), open = options.hidden; options.hidden = !open; $('#toggle-sort').setAttribute('aria-expanded',String(open)); };
$('#toggle-filter').onclick = () => { const options = $('#filter-options'), open = options.hidden; options.hidden = !open; $('#toggle-filter').setAttribute('aria-expanded',String(open)); };
$('#restaurant-form').onsubmit = async event => {
  event.preventDefault(); const fields = Object.fromEntries(new FormData(event.currentTarget));
  const name = fields.name.trim();
  const duplicate = restaurants.some(item => item.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
  if (duplicate && !window.confirm(`“${name}” is already in your restaurant list. It may be a duplicate. Submit it anyway?`)) return;
  const {data:created,error} = await db.from('restaurants').insert({couple_id:coupleId,name,cuisine:fields.cuisine,neighborhood:fields.neighborhood,style:fields.style,outdoor:fields.outdoor,distance:fields.distance,timing:fields.timing,note:fields.note,added_by:currentUser.id}).select('id').single();
  if (error) { toast(error.message); return; } await sendEmailNotification('restaurant_approval',created.id); $('#modal').classList.remove('open'); toast('Sent for approval'); await loadSharedData(); showView('pending');
};
document.addEventListener('click', async event => {
  const visitButton = event.target.closest('[data-visit]');
  if (visitButton) { visitTargetId = visitButton.dataset.visit; const item = restaurants.find(row => row.id === visitTargetId); if (!item) return; $('#visit-form').reset(); const today = new Date(); $('#visit-date').value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`; $('#visit-date').max = $('#visit-date').value; $('#visit-title').textContent = `Log visit · ${item.name}`; $('#visit-modal').classList.add('open'); return; }
  const removeButton = event.target.closest('[data-request-removal]');
  if (removeButton) {
    const item = restaurants.find(row => row.id === removeButton.dataset.requestRemoval);
    if (!item || !window.confirm(`Send a request to remove ${item.name}?`)) return;
    const {data:requestId,error} = await db.rpc('request_restaurant_removal',{target_restaurant:item.id});
    if (error) toast(error.message); else { await sendEmailNotification('removal_approval',requestId); toast('Removal sent for approval'); await loadSharedData(); showView('pending'); }
    return;
  }
  const approveButton = event.target.closest('[data-approve]'), rejectButton = event.target.closest('[data-reject]');
  if (approveButton) { const {error} = await db.rpc('approve_restaurant',{target_restaurant:approveButton.dataset.approve}); if (error) toast(error.message); else { toast('Restaurant approved'); await loadSharedData(); } }
  if (rejectButton && window.confirm('Pass on this restaurant suggestion?')) { const {error} = await db.from('restaurants').delete().eq('couple_id',coupleId).eq('id',rejectButton.dataset.reject); if (error) toast(error.message); else { toast('Suggestion removed'); await loadSharedData(); } }
  const removeApprove = event.target.closest('[data-removal-approve]'), removeKeep = event.target.closest('[data-removal-reject]');
  if (removeApprove || removeKeep) {
    const approve = Boolean(removeApprove), button = removeApprove || removeKeep;
    if (!window.confirm(approve ? 'Remove this restaurant from the shared list permanently?' : 'Keep this restaurant in the shared list?')) return;
    const {error} = await db.rpc('decide_restaurant_removal',{request_id:button.dataset.removalApprove || button.dataset.removalReject,approve});
    if (error) toast(error.message); else { toast(approve ? 'Restaurant removed' : 'Restaurant kept'); await loadSharedData(); }
  }
});
function closeVisit() { $('#visit-modal').classList.remove('open'); }
$('#close-visit').onclick = $('#cancel-visit').onclick = closeVisit;
$('#visit-modal').onclick = event => { if (event.target.id === 'visit-modal') closeVisit(); };
$('#visit-form').onsubmit = async event => {
  event.preventDefault(); const date = $('#visit-date').value, item = restaurants.find(row => row.id === visitTargetId); if (!item || !date) return;
  if (!window.confirm(`Log ${item.name} as visited on ${new Date(`${date}T12:00:00`).toLocaleDateString()}?`)) return;
  const {error} = await db.from('restaurants').update({visited:date}).eq('couple_id',coupleId).eq('id',item.id);
  if (error) { toast(error.message); return; } closeVisit(); await loadSharedData(); toast(`Visit date saved for ${item.name}`);
};
$('#open-game').onclick = async () => {
  const {data,error} = await db.from('game_sessions').select('*').eq('couple_id',coupleId).eq('status','in_progress').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if (error) { toast(error.message); return; }
  if (data) {
    activeGame = mapGameSession(data); updateActiveGameButton();
    window.alert('There is already an ongoing game. Continue it with “How its going”.');
    return;
  }
  activeGame = null; updateActiveGameButton(); showView('game'); showSettings();
};
$('#resume-game').onclick = async () => {
  await syncActiveGame();
  if (activeGame && $('#game-view').classList.contains('active-view')) return;
  if (activeGame) await handleGameSession(activeGame);
};
$('#game-back').onclick = () => showView('home');
function showSettings() {
  $('#game-kicker').textContent = '';
  const cuisines = [...new Set(restaurants.map(item => item.cuisine))].sort((a,b) => a.localeCompare(b));
  $('#game-content').innerHTML = `<h1>Tonight’s settings</h1><div class="settings-grid"><div class="setting"><label>Distance</label><select id="g-distance"><option value="">Choose…</option><option value="any">Either</option><option>Close</option><option>Far</option></select></div><div class="setting"><label>Atmosphere</label><select id="g-style"><option value="">Choose…</option><option value="any">Either</option><option>Fancy</option><option>Casual</option></select></div><div class="setting"><label>Outdoor dining</label><select id="g-outdoor"><option value="">Choose…</option><option value="any">Either</option><option value="outdoor">Outdoor</option><option value="indoor">Indoor</option></select></div><div class="setting"><label>Timing</label><select id="g-timing"><option value="">Choose…</option><option value="any">Either</option><option>Reservation</option><option>Walk-in</option></select></div></div><details class="cuisine-exclusions"><summary id="exclude-summary">Exclude cuisines (0/3)</summary><div id="exclude-cuisines">${cuisines.map(cuisine => `<label><input type="checkbox" value="${esc(cuisine)}">${esc(cuisine)}</label>`).join('')}</div></details><div class="player-select"><label>Starting player</label><select id="g-player"><option>You</option><option>Becca</option></select></div><button class="button primary start-button" id="start-game">Start</button><div id="pool-warning"></div>`;
  $('#g-player').value = playerName;
  $('#exclude-cuisines').onchange = event => {
    const checked = [...$('#exclude-cuisines').querySelectorAll('input:checked')];
    if (checked.length > 3) { event.target.checked = false; toast('Choose up to 3 cuisines to exclude.'); }
    const selected = $('#exclude-cuisines').querySelectorAll('input:checked').length;
    $('#exclude-summary').textContent = `Exclude cuisines (${selected}/3)`;
  };
  $('#start-game').onclick = startGame;
}
async function startGame() {
  const {data:ongoing,error:ongoingError} = await db.from('game_sessions').select('*').eq('couple_id',coupleId).eq('status','in_progress').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if (ongoingError) { toast(ongoingError.message); return; }
  if (ongoing) {
    activeGame = mapGameSession(ongoing); updateActiveGameButton();
    window.alert('There is already an ongoing game. Continue it with “How its going”.');
    showView('home');
    return;
  }
  const distance = $('#g-distance').value, style = $('#g-style').value, outdoor = $('#g-outdoor').value, timing = $('#g-timing').value, starter = $('#g-player').value;
  if (!distance || !style || !outdoor || !timing) { toast('Choose all four settings first.'); return; }
  const excludedCuisines = [...$('#exclude-cuisines').querySelectorAll('input:checked')].map(input => input.value);
  let pool = restaurants.filter(item => item.approved && (distance === 'any' || item.distance === distance) && (style === 'any' || item.style === style) && (timing === 'any' || item.timing === timing) && !excludedCuisines.includes(item.cuisine) && (outdoor === 'any' || (outdoor === 'outdoor' ? item.outdoor !== 'indoor' : item.outdoor !== 'outdoor')));
  if (pool.length < 5) { $('#pool-warning').innerHTML = `<div class="pool-warning">${pool.length} matches. Add restaurants or change settings.</div>`; return; }
  pool = pool.map(item => ({...item,weight:Math.max(1,Math.min(9,Math.floor((Date.now()-new Date((item.visited||'2020-01-01')+'T00:00:00'))/86400000/120)+1))}));
  const chosen = [];
  while (chosen.length < 5) { const total = pool.reduce((sum,item) => sum + item.weight,0); let number = Math.random() * total; const index = pool.findIndex(item => (number -= item.weight) <= 0); chosen.push(pool.splice(Math.max(index,0),1)[0]); }
  const row = {couple_id:coupleId,started_by:currentUser.id,starter_name:starter,current_player:starter === 'You' ? 'Becca' : 'You',round:0,status:'in_progress',candidates:chosen,removed:[]};
  const {data,error} = await db.from('game_sessions').insert(row).select('*').single();
  if (error) { toast(error.message); return; }
  await sendEmailNotification('game_started',data.id);
  game = mapGameSession(data); await handleGameSession(data);
}
function showRound() {
  const remaining = 2 - game.selected.length;
  $('#game-kicker').textContent = `PLAYER ${game.currentPlayer.toUpperCase()}`;
  $('#game-content').innerHTML = `<h1>Choose 2 to remove</h1><p class="game-subtitle"><span class="turn-count">${remaining}</span> remaining</p><div class="game-cards">${game.candidates.map(item => card(item,{game:true,selected:game.selected.includes(item.id)})).join('')}</div><button class="button primary" id="send-turn" ${remaining ? 'disabled style="opacity:.45;cursor:not-allowed"' : ''}>${game.round === 0 ? 'Pass 2' : 'Reveal dinner'} <span>↗</span></button>`;
  $$('[data-game-id]').forEach(element => {
    const toggle = () => { const id = element.dataset.gameId; if (game.selected.includes(id)) game.selected = game.selected.filter(value => value !== id); else if (game.selected.length < 2) game.selected.push(id); showRound(); };
    element.onclick = toggle; element.onkeydown = keyEvent => { if (keyEvent.key === 'Enter' || keyEvent.key === ' ') { keyEvent.preventDefault(); toggle(); } };
  });
  $('#send-turn').onclick = async () => {
    const removed = [...game.removed,...game.candidates.filter(item => game.selected.includes(item.id)).map(item => ({restaurantId:item.id,name:item.name,player:game.currentPlayer}))];
    const candidates = game.candidates.filter(item => !game.selected.includes(item.id));
    if (game.round === 0) {
      const {data,error} = await db.from('game_sessions').update({candidates,removed,current_player:game.starterName,round:1}).eq('couple_id',coupleId).eq('id',game.id).select('*').single();
      if (error) { toast(error.message); return; } await sendEmailNotification('game_turn',data.id); await handleGameSession(data);
    } else await finishGame(candidates[0],removed);
  };
}
async function finishGame(winner,removed) {
  const winnerData = {id:winner.id,name:winner.name,cuisine:winner.cuisine,neighborhood:winner.neighborhood,style:winner.style,outdoor:winner.outdoor,timing:winner.timing,note:winner.note};
  const {error:gameError} = await db.from('games').insert({couple_id:coupleId,started_by:currentUser.id,winner_restaurant_id:winner.id,winner_name:winner.name,winner_cuisine:winner.cuisine,winner_neighborhood:winner.neighborhood,removed}).select('id').single();
  if (gameError) { toast(gameError.message); return; }
  const {data,error} = await db.from('game_sessions').update({status:'completed',removed,winner:winnerData}).eq('couple_id',coupleId).eq('id',game.id).select('*').single();
  if (error) { toast(error.message); return; } await loadSharedData(); await handleGameSession(data);
}
function renderWinner(winner) {
  $('#game-kicker').textContent = 'TONIGHT';
  $('#game-content').innerHTML = `<h1>${esc(winner.name)}</h1><p class="game-subtitle">${esc(winner.cuisine)} · ${esc(winner.neighborhood)}</p><article class="restaurant-card final-pick"><div class="card-body"><div class="tags"><span class="tag">${esc(winner.style)}</span><span class="tag">${winner.outdoor === 'both' ? 'Indoor + outdoor' : winner.outdoor === 'outdoor' ? 'Outdoor' : 'Indoor'}</span><span class="tag">${esc(winner.timing || 'Reservation')}</span></div>${winner.note ? `<div class="meta note">${esc(winner.note)}</div>` : ''}</div></article><button class="button primary" id="done-game">Done</button>`;
  $('#done-game').onclick = () => showView('home');
}
boot();
