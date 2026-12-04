/* Huddle in other languages.
   The app is written in English; this file translates what's on screen as it appears,
   so the rest of the code doesn't need to change. Rows are [English, Spanish, Portuguese, French].
   A "{}" in a row stands for a name, number or title that is kept as it is.
   Names, titles and chat messages are never translated (see SKIP). */
(() => {
  'use strict';

  const LANGS = { en: 'English', es: 'Español', pt: 'Português', fr: 'Français' };
  const COLS = { es: 1, pt: 2, fr: 3 };

  const ROWS = [
    // ---- welcome screen and sign-in ----
    ['Watch and listen together.', 'Mira y escucha en grupo.', 'Assista e ouça juntos.', 'Regardez et écoutez ensemble.'],
    ['Talk while you do.', 'Y habla mientras tanto.', 'E converse enquanto isso.', 'Et parlez en même temps.'],
    ['Podcasts, YouTube, movies, anime and live sports. Invite up to 3 friends, press play at the same moment, and talk by voice and video.',
      'Podcasts, YouTube, películas, anime y deportes en vivo. Invita hasta a 3 amigos, denle play al mismo tiempo y hablen por voz y video.',
      'Podcasts, YouTube, filmes, anime e esportes ao vivo. Convide até 3 amigos, deem play no mesmo instante e conversem por voz e vídeo.',
      'Podcasts, YouTube, films, anime et sport en direct. Invitez jusqu’à 3 amis, lancez la lecture au même moment et parlez en audio et en vidéo.'],
    ['Sign up', 'Registrarse', 'Criar conta', 'S’inscrire'],
    ['Log in', 'Iniciar sesión', 'Entrar', 'Se connecter'],
    ['Guest', 'Invitado', 'Convidado', 'Invité'],
    ['How to join', 'Cómo entrar', 'Como entrar', 'Comment rejoindre'],
    ['Display name', 'Nombre visible', 'Nome de exibição', 'Nom affiché'],
    ['Username', 'Usuario', 'Usuário', 'Nom d’utilisateur'],
    ['Email', 'Correo electrónico', 'E-mail', 'E-mail'],
    ['Password', 'Contraseña', 'Senha', 'Mot de passe'],
    ['Username or email', 'Usuario o correo', 'Usuário ou e-mail', 'Nom d’utilisateur ou e-mail'],
    ['At least 8 characters', 'Al menos 8 caracteres', 'Pelo menos 8 caracteres', 'Au moins 8 caractères'],
    ['Pick your character', 'Elige tu personaje', 'Escolha seu personagem', 'Choisissez votre personnage'],
    ['Characters', 'Personajes', 'Personagens', 'Personnages'],
    ['Room code', 'Código de sala', 'Código da sala', 'Code du salon'],
    ['(optional)', '(opcional)', '(opcional)', '(facultatif)'],
    ['Leave blank to start a new room', 'Déjalo vacío para crear una sala nueva', 'Deixe em branco para criar uma sala nova', 'Laissez vide pour créer un nouveau salon'],
    ['Start listening', 'Empezar', 'Começar', 'Commencer'],
    ['Join room {}', 'Entrar a la sala {}', 'Entrar na sala {}', 'Rejoindre le salon {}'],
    ['Create account & start', 'Crear cuenta y empezar', 'Criar conta e começar', 'Créer un compte et commencer'],
    ['Log in & start', 'Entrar y empezar', 'Entrar e começar', 'Se connecter et commencer'],
    ['One sec…', 'Un momento…', 'Um instante…', 'Un instant…'],
    ['Connecting…', 'Conectando…', 'Conectando…', 'Connexion…'],
    ['We\'ll ask to use your microphone so you can talk. Headphones work best.', 'Te pediremos usar el micrófono para que puedas hablar. Con audífonos funciona mejor.', 'Vamos pedir acesso ao microfone para você falar. Fones de ouvido funcionam melhor.', 'Nous vous demanderons le micro pour que vous puissiez parler. Avec des écouteurs, c’est mieux.'],
    ['Not you? Log out', '¿No eres tú? Cerrar sesión', 'Não é você? Sair', 'Ce n’est pas vous ? Se déconnecter'],
    ['By joining you agree to the', 'Al entrar aceptas los', 'Ao entrar você aceita os', 'En rejoignant, vous acceptez les'],
    ['Terms & Privacy Policy', 'Términos y la Política de privacidad', 'Termos e a Política de privacidade', 'Conditions et la Politique de confidentialité'],
    ['Welcome back, {}', 'Hola de nuevo, {}', 'Que bom te ver, {}', 'Bon retour, {}'],
    ['Welcome, {}!', '¡Bienvenido, {}!', 'Bem-vindo, {}!', 'Bienvenue, {} !'],
    ['Please type a name.', 'Escribe un nombre.', 'Digite um nome.', 'Saisissez un nom.'],
    ['Install the app', 'Instalar la app', 'Instalar o app', 'Installer l’app'],
    ['Tip: tap Share, then “Add to Home Screen” to install Huddle as an app.', 'Consejo: toca Compartir y luego “Agregar a inicio” para instalar Huddle como app.', 'Dica: toque em Compartilhar e depois em “Adicionar à Tela de Início” para instalar o Huddle.', 'Astuce : touchez Partager, puis « Sur l’écran d’accueil » pour installer Huddle.'],
    ['Forgot password?', '¿Olvidaste tu contraseña?', 'Esqueceu a senha?', 'Mot de passe oublié ?'],
    ['Forgot your password?', '¿Olvidaste tu contraseña?', 'Esqueceu sua senha?', 'Mot de passe oublié ?'],
    ['Type the email you signed up with and we’ll send you a link to choose a new one.', 'Escribe el correo con el que te registraste y te enviaremos un enlace para elegir una nueva.', 'Digite o e-mail do cadastro e enviaremos um link para escolher uma nova.', 'Saisissez l’e-mail de votre compte et nous vous enverrons un lien pour en choisir un nouveau.'],
    ['Send link', 'Enviar enlace', 'Enviar link', 'Envoyer le lien'],
    ['If {} has a Huddle account, a link is on its way. It works for 30 minutes. Check your spam folder too.', 'Si {} tiene una cuenta de Huddle, el enlace va en camino. Funciona por 30 minutos. Revisa también la carpeta de spam.', 'Se {} tiver uma conta no Huddle, o link está a caminho. Ele vale por 30 minutos. Veja também o spam.', 'Si {} a un compte Huddle, un lien arrive. Il est valable 30 minutes. Vérifiez aussi vos spams.'],
    ['Choose a new password', 'Elige una contraseña nueva', 'Escolha uma nova senha', 'Choisissez un nouveau mot de passe'],
    ['New password', 'Contraseña nueva', 'Nova senha', 'Nouveau mot de passe'],
    ['Type it again', 'Escríbela otra vez', 'Digite de novo', 'Saisissez-le à nouveau'],
    ['Save password', 'Guardar contraseña', 'Salvar senha', 'Enregistrer'],
    ['Those passwords don’t match.', 'Las contraseñas no coinciden.', 'As senhas não coincidem.', 'Les mots de passe ne correspondent pas.'],
    ['Password changed. Log in with your new one.', 'Contraseña cambiada. Inicia sesión con la nueva.', 'Senha alterada. Entre com a nova.', 'Mot de passe modifié. Connectez-vous avec le nouveau.'],

    // ---- top bar, tabs, home ----
    ['Donate', 'Donar', 'Doar', 'Faire un don'],
    ['Share', 'Compartir', 'Compartilhar', 'Partager'],
    ['Invite friends', 'Invitar amigos', 'Convidar amigos', 'Inviter des amis'],
    ['Invite', 'Invitar', 'Convidar', 'Inviter'],
    ['Invite a friend', 'Invitar a un amigo', 'Convidar um amigo', 'Inviter un ami'],
    ['Room code', 'Código de sala', 'Código da sala', 'Code du salon'],
    ['Home', 'Inicio', 'Início', 'Accueil'],
    ['Search', 'Buscar', 'Buscar', 'Rechercher'],
    ['Room', 'Sala', 'Sala', 'Salon'],
    ['You', 'Tú', 'Você', 'Vous'],
    ['Main', 'Principal', 'Principal', 'Principal'],
    ['What to browse', 'Qué explorar', 'O que explorar', 'Que parcourir'],
    ['Podcasts', 'Podcasts', 'Podcasts', 'Podcasts'],
    ['Movies', 'Películas', 'Filmes', 'Films'],
    ['Sports', 'Deportes', 'Esportes', 'Sport'],
    ['Live', 'En vivo', 'Ao vivo', 'En direct'],
    ['Categories', 'Categorías', 'Categorias', 'Catégories'],
    ['For you', 'Para ti', 'Para você', 'Pour vous'],
    ['See all', 'Ver todo', 'Ver tudo', 'Tout voir'],
    ['See all {}', 'Ver todo: {}', 'Ver tudo: {}', 'Tout voir : {}'],
    ['Previous page of {}', 'Página anterior de {}', 'Página anterior de {}', 'Page précédente de {}'],
    ['Next page of {}', 'Página siguiente de {}', 'Próxima página de {}', 'Page suivante de {}'],
    ['Back', 'Atrás', 'Voltar', 'Retour'],
    ['Search this category', 'Buscar en esta categoría', 'Buscar nesta categoria', 'Rechercher dans cette catégorie'],
    ['Search in {}', 'Buscar en {}', 'Buscar em {}', 'Rechercher dans {}'],
    ['“{}” in {}', '“{}” en {}', '“{}” em {}', '« {} » dans {}'],
    ['Nothing found for “{}” here. Try another word.', 'No encontramos “{}” aquí. Prueba otra palabra.', 'Nada encontrado para “{}” aqui. Tente outra palavra.', 'Rien trouvé pour « {} » ici. Essayez un autre mot.'],
    ['Nothing here right now.', 'No hay nada aquí por ahora.', 'Nada aqui por enquanto.', 'Rien ici pour l’instant.'],
    ['Featured podcasts', 'Podcasts destacados', 'Podcasts em destaque', 'Podcasts à la une'],
    ['#{} in Top Charts', '#{} en los más escuchados', '#{} nas paradas', 'N° {} du classement'],
    ['Play latest', 'Último episodio', 'Último episódio', 'Dernier épisode'],
    ['Episodes', 'Episodios', 'Episódios', 'Épisodes'],
    ['Tap Episodes to see what this show is about.', 'Toca Episodios para ver de qué trata este programa.', 'Toque em Episódios para ver do que se trata.', 'Touchez Épisodes pour découvrir l’émission.'],
    ['Previous featured show', 'Programa destacado anterior', 'Destaque anterior', 'Émission précédente'],
    ['Next featured show', 'Siguiente programa destacado', 'Próximo destaque', 'Émission suivante'],
    ['Got a YouTube link?', '¿Tienes un enlace de YouTube?', 'Tem um link do YouTube?', 'Un lien YouTube ?'],
    ['Paste it and it plays for everyone.', 'Pégalo y se reproduce para todos.', 'Cole e ele toca para todos.', 'Collez-le et il démarre pour tout le monde.'],
    ['Paste YouTube link', 'Pega el enlace de YouTube', 'Cole o link do YouTube', 'Collez le lien YouTube'],
    ['YouTube link', 'Enlace de YouTube', 'Link do YouTube', 'Lien YouTube'],
    ['Play', 'Reproducir', 'Tocar', 'Lire'],
    ['That doesn’t look like a YouTube link', 'Eso no parece un enlace de YouTube', 'Isso não parece um link do YouTube', 'Ce n’est pas un lien YouTube'],
    ['Paste a YouTube link instead', 'Mejor pega un enlace de YouTube', 'Cole um link do YouTube', 'Collez plutôt un lien YouTube'],
    ['YouTube rows (live streams, video podcasts and categories) appear once a YouTube key is added to the server. Until then, paste any YouTube link above.', 'Las filas de YouTube aparecen cuando se agrega una clave de YouTube al servidor. Mientras tanto, pega cualquier enlace de YouTube arriba.', 'As fileiras do YouTube aparecem quando uma chave do YouTube é adicionada ao servidor. Até lá, cole qualquer link do YouTube acima.', 'Les rangées YouTube apparaissent une fois une clé YouTube ajoutée au serveur. En attendant, collez un lien YouTube ci-dessus.'],
    ['Movies couldn’t load right now. Try again in a minute.', 'Las películas no cargaron. Intenta en un minuto.', 'Os filmes não carregaram. Tente em um minuto.', 'Les films n’ont pas pu charger. Réessayez dans une minute.'],
    ['Scores couldn’t load right now. Try again in a minute.', 'Los marcadores no cargaron. Intenta en un minuto.', 'Os placares não carregaram. Tente em um minuto.', 'Les scores n’ont pas pu charger. Réessayez dans une minute.'],
    ['Classic film', 'Película clásica', 'Filme clássico', 'Film classique'],
    ['Classic film · {}', 'Película clásica · {}', 'Filme clássico · {}', 'Film classique · {}'],
    ['Free classic film', 'Película clásica gratis', 'Filme clássico grátis', 'Film classique gratuit'],
    ['LIVE', 'EN VIVO', 'AO VIVO', 'DIRECT'],
    ['{} watching', '{} viendo', '{} assistindo', '{} spectateurs'],
    ['{} at {}', '{} vs. {}', '{} x {}', '{} contre {}'],
    ['{} · Tap for highlights', '{} · Toca para ver lo mejor', '{} · Toque para os melhores momentos', '{} · Touchez pour les temps forts'],
    ['Highlights need YouTube search on this server', 'Los resúmenes necesitan la búsqueda de YouTube en este servidor', 'Os melhores momentos precisam da busca do YouTube no servidor', 'Les temps forts nécessitent la recherche YouTube sur ce serveur'],
    // category names
    ['Top Charts', 'Más escuchados', 'Mais ouvidos', 'Top'],
    ['Top shows', 'Los más populares', 'Mais populares', 'Les plus écoutés'],
    ['Comedy', 'Comedia', 'Comédia', 'Comédie'],
    ['True Crime', 'Crímenes reales', 'Crimes reais', 'Faits divers'],
    ['True crime', 'Crímenes reales', 'Crimes reais', 'Faits divers'],
    ['News', 'Noticias', 'Notícias', 'Actualités'],
    ['Technology', 'Tecnología', 'Tecnologia', 'Technologie'],
    ['Islamic', 'Islámico', 'Islâmico', 'Islam'],
    ['Society & Culture', 'Sociedad y cultura', 'Sociedade e cultura', 'Société et culture'],
    ['Business', 'Negocios', 'Negócios', 'Business'],
    ['History', 'Historia', 'História', 'Histoire'],
    ['Science', 'Ciencia', 'Ciência', 'Sciences'],
    ['Health & Fitness', 'Salud y bienestar', 'Saúde e bem-estar', 'Santé et forme'],
    ['TV & Film', 'TV y cine', 'TV e cinema', 'Télé et cinéma'],
    ['Music', 'Música', 'Música', 'Musique'],
    ['Education', 'Educación', 'Educação', 'Éducation'],
    ['Fiction', 'Ficción', 'Ficção', 'Fiction'],
    ['Arts', 'Arte', 'Artes', 'Arts'],
    ['Video podcasts', 'Videopodcasts', 'Videocasts', 'Podcasts vidéo'],
    ['Live now', 'En vivo ahora', 'Ao vivo agora', 'En direct'],
    ['Anime episodes', 'Episodios de anime', 'Episódios de anime', 'Épisodes d’anime'],
    ['Anime movies', 'Películas de anime', 'Filmes de anime', 'Films d’anime'],
    ['Anime: doblaje en español', 'Anime: doblaje en español', 'Anime: dublado em espanhol', 'Anime : doublé en espagnol'],
    ['Anime: subtitulado en español', 'Anime: subtitulado en español', 'Anime: legendado em espanhol', 'Anime : sous-titré en espagnol'],
    ['Interviews', 'Entrevistas', 'Entrevistas', 'Interviews'],
    ['News & politics', 'Noticias y política', 'Notícias e política', 'Actualité et politique'],
    ['Gaming', 'Videojuegos', 'Games', 'Jeux vidéo'],
    ['Tech', 'Tecnología', 'Tecnologia', 'Tech'],
    ['Most watched', 'Las más vistas', 'Mais assistidos', 'Les plus vus'],
    ['Horror', 'Terror', 'Terror', 'Horreur'],
    ['Sci-Fi', 'Ciencia ficción', 'Ficção científica', 'Science-fiction'],
    ['Film Noir', 'Cine negro', 'Filme noir', 'Film noir'],
    ['Mystery & Crime', 'Misterio y crimen', 'Mistério e crime', 'Mystère et policier'],
    ['Westerns', 'Westerns', 'Faroeste', 'Westerns'],
    ['Action & Adventure', 'Acción y aventura', 'Ação e aventura', 'Action et aventure'],
    ['Drama', 'Drama', 'Drama', 'Drame'],
    ['Romance', 'Romance', 'Romance', 'Romance'],
    ['Cartoons', 'Caricaturas', 'Desenhos', 'Dessins animés'],
    ['Silent Films', 'Cine mudo', 'Cinema mudo', 'Films muets'],
    ['Live & today', 'En vivo y hoy', 'Ao vivo e hoje', 'En direct et aujourd’hui'],
    ['College Football', 'Fútbol americano universitario', 'Futebol americano universitário', 'Football universitaire'],
    ['Champions League', 'Champions League', 'Liga dos Campeões', 'Ligue des champions'],

    // ---- search ----
    ['Shows, topics, or a YouTube link', 'Programas, temas o un enlace de YouTube', 'Programas, temas ou um link do YouTube', 'Émissions, sujets ou lien YouTube'],
    ['Search YouTube for videos and live streams, or paste a link.', 'Busca videos y transmisiones en YouTube, o pega un enlace.', 'Busque vídeos e lives no YouTube, ou cole um link.', 'Cherchez des vidéos et directs sur YouTube, ou collez un lien.'],
    ['Search millions of shows from the Apple Podcasts directory.', 'Busca entre millones de programas de Apple Podcasts.', 'Busque entre milhões de programas do Apple Podcasts.', 'Cherchez parmi des millions d’émissions d’Apple Podcasts.'],
    ['No results for “{}”.', 'No hay resultados para “{}”.', 'Nenhum resultado para “{}”.', 'Aucun résultat pour « {} ».'],

    // ---- show / video page ----
    ['Show details', 'Detalles', 'Detalhes', 'Détails'],
    ['Podcast', 'Podcast', 'Podcast', 'Podcast'],
    ['Read more', 'Leer más', 'Ler mais', 'Lire la suite'],
    ['Play latest for everyone', 'Último episodio para todos', 'Último episódio para todos', 'Dernier épisode pour tous'],
    ['▶ Play for everyone', '▶ Reproducir para todos', '▶ Tocar para todos', '▶ Lire pour tous'],
    ['● Watch live together', '● Ver en vivo juntos', '● Assistir ao vivo juntos', '● Regarder en direct ensemble'],
    ['+ Add to queue', '+ Agregar a la fila', '+ Adicionar à fila', '+ Ajouter à la file'],
    ['Added to Up next', 'Agregado a Lo que sigue', 'Adicionado a A seguir', 'Ajouté à la suite'],
    ['Save to favorites', 'Guardar en favoritos', 'Salvar nos favoritos', 'Ajouter aux favoris'],
    ['Remove from favorites', 'Quitar de favoritos', 'Remover dos favoritos', 'Retirer des favoris'],
    ['Saved to favorites', 'Guardado en favoritos', 'Salvo nos favoritos', 'Ajouté aux favoris'],
    ['Removed from favorites', 'Quitado de favoritos', 'Removido dos favoritos', 'Retiré des favoris'],
    ['Loading episodes…', 'Cargando episodios…', 'Carregando episódios…', 'Chargement des épisodes…'],
    ['Loading…', 'Cargando…', 'Carregando…', 'Chargement…'],
    ['No episodes found', 'No se encontraron episodios', 'Nenhum episódio encontrado', 'Aucun épisode trouvé'],
    ['Getting the film ready…', 'Preparando la película…', 'Preparando o filme…', 'Préparation du film…'],
    ['● Live on YouTube', '● En vivo en YouTube', '● Ao vivo no YouTube', '● En direct sur YouTube'],
    ['● Live on Twitch', '● En vivo en Twitch', '● Ao vivo na Twitch', '● En direct sur Twitch'],
    ['This film couldn’t be loaded', 'No se pudo cargar esta película', 'Não foi possível carregar este filme', 'Impossible de charger ce film'],
    ['This episode couldn’t be loaded', 'No se pudo cargar este episodio', 'Não foi possível carregar este episódio', 'Impossible de charger cet épisode'],
    ['Can’t play this one', 'No se puede reproducir', 'Não dá para tocar este', 'Lecture impossible'],

    // ---- room ----
    ['People in the room', 'Personas en la sala', 'Pessoas na sala', 'Personnes dans le salon'],
    ['Open seat', 'Lugar libre', 'Lugar livre', 'Place libre'],
    ['Leave room', 'Salir de la sala', 'Sair da sala', 'Quitter le salon'],
    ['Leave this room?', '¿Salir de esta sala?', 'Sair desta sala?', 'Quitter ce salon ?'],
    ['Push to talk', 'Presionar para hablar', 'Apertar para falar', 'Appuyer pour parler'],
    ['Hold to talk', 'Mantén presionado para hablar', 'Segure para falar', 'Maintenez pour parler'],
    ['Lower the show when someone talks', 'Bajar el volumen cuando alguien habla', 'Abaixar o som quando alguém fala', 'Baisser le son quand quelqu’un parle'],
    ['Chat', 'Chat', 'Chat', 'Discussion'],
    ['Up next', 'Lo que sigue', 'A seguir', 'À suivre'],
    ['Say something…', 'Escribe algo…', 'Diga algo…', 'Dites quelque chose…'],
    ['Chat message', 'Mensaje', 'Mensagem', 'Message'],
    ['Send', 'Enviar', 'Enviar', 'Envoyer'],
    ['Mute microphone', 'Silenciar micrófono', 'Silenciar microfone', 'Couper le micro'],
    ['Unmute microphone', 'Activar micrófono', 'Ativar microfone', 'Activer le micro'],
    ['Turn camera on', 'Encender cámara', 'Ligar câmera', 'Activer la caméra'],
    ['Turn camera off', 'Apagar cámara', 'Desligar câmera', 'Couper la caméra'],
    ['Mic is on', 'Micrófono encendido', 'Microfone ligado', 'Micro activé'],
    ['Muted', 'Silenciado', 'Silenciado', 'Muet'],
    ['You’re muted', 'Estás silenciado', 'Você está silenciado', 'Vous êtes en muet'],
    ['Mic off · listening only', 'Micrófono apagado · solo escuchando', 'Microfone desligado · só ouvindo', 'Micro coupé · écoute seule'],
    ['Mic is off. You can still listen and chat.', 'El micrófono está apagado. Aún puedes escuchar y chatear.', 'O microfone está desligado. Você ainda pode ouvir e conversar.', 'Le micro est coupé. Vous pouvez toujours écouter et discuter.'],
    ['Listening only', 'Solo escuchando', 'Só ouvindo', 'Écoute seule'],
    ['Talking…', 'Hablando…', 'Falando…', 'Parle…'],
    ['Voice connects when friends join. Wear headphones so the show doesn’t echo.', 'La voz se conecta cuando entran tus amigos. Usa audífonos para evitar eco.', 'A voz conecta quando os amigos entram. Use fones para evitar eco.', 'La voix se connecte quand vos amis arrivent. Portez des écouteurs pour éviter l’écho.'],
    ['Voice connected with {} person', 'Voz conectada con {} persona', 'Voz conectada com {} pessoa', 'Voix connectée avec {} personne'],
    ['Voice connected with {} people', 'Voz conectada con {} personas', 'Voz conectada com {} pessoas', 'Voix connectée avec {} personnes'],
    ['Voice couldn’t connect on this network', 'La voz no pudo conectarse en esta red', 'A voz não conectou nesta rede', 'La voix n’a pas pu se connecter sur ce réseau'],
    ['Reconnecting…', 'Reconectando…', 'Reconectando…', 'Reconnexion…'],
    ['No connection', 'Sin conexión', 'Sem conexão', 'Pas de connexion'],
    ['Camera is blocked. Allow it in your browser settings.', 'La cámara está bloqueada. Permítela en la configuración del navegador.', 'A câmera está bloqueada. Permita nas configurações do navegador.', 'La caméra est bloquée. Autorisez-la dans les réglages du navigateur.'],
    ['This browser can’t use the camera', 'Este navegador no puede usar la cámara', 'Este navegador não pode usar a câmera', 'Ce navigateur ne peut pas utiliser la caméra'],
    ['{} joined', '{} entró', '{} entrou', '{} a rejoint'],
    ['@{} joined the room', '@{} entró a la sala', '@{} entrou na sala', '@{} a rejoint le salon'],
    ['@{} left', '@{} salió', '@{} saiu', '@{} est parti'],
    ['That room is full ({} people max). Try another code.', 'Esa sala está llena ({} personas máx.). Prueba otro código.', 'Essa sala está cheia ({} pessoas no máx.). Tente outro código.', 'Ce salon est complet ({} personnes max). Essayez un autre code.'],
    ['You’re in this room now', 'Ya estás en esta sala', 'Você já está nesta sala', 'Vous êtes déjà dans ce salon'],
    ['You can’t join this room.', 'No puedes entrar a esta sala.', 'Você não pode entrar nesta sala.', 'Vous ne pouvez pas rejoindre ce salon.'],
    ['That room isn’t open.', 'Esa sala no está abierta.', 'Essa sala não está aberta.', 'Ce salon n’est pas ouvert.'],
    ['You were removed from the room.', 'Te sacaron de la sala.', 'Você foi removido da sala.', 'Vous avez été retiré du salon.'],
    ['The owner closed that room.', 'El dueño cerró esa sala.', 'O dono fechou essa sala.', 'Le propriétaire a fermé ce salon.'],
    ['Remove {} from queue', 'Quitar {} de la fila', 'Remover {} da fila', 'Retirer {} de la file'],

    // ---- player ----
    ['Now playing', 'Reproduciendo', 'Tocando agora', 'En cours'],
    ['Listening together', 'Escuchando juntos', 'Ouvindo juntos', 'Écoute ensemble'],
    ['Watching together', 'Viendo juntos', 'Assistindo juntos', 'Visionnage ensemble'],
    ['● Live together', '● En vivo juntos', '● Ao vivo juntos', '● En direct ensemble'],
    ['Close now playing', 'Cerrar reproductor', 'Fechar player', 'Fermer le lecteur'],
    ['Open now playing', 'Abrir reproductor', 'Abrir player', 'Ouvrir le lecteur'],
    ['Open room', 'Abrir sala', 'Abrir sala', 'Ouvrir le salon'],
    ['Play for everyone', 'Reproducir para todos', 'Tocar para todos', 'Lire pour tous'],
    ['Pause for everyone', 'Pausar para todos', 'Pausar para todos', 'Pause pour tous'],
    ['Playing for everyone', 'Reproduciendo para todos', 'Tocando para todos', 'Lecture pour tous'],
    ['Paused for everyone', 'En pausa para todos', 'Pausado para todos', 'En pause pour tous'],
    ['Back 15 seconds', 'Atrás 15 segundos', 'Voltar 15 segundos', 'Reculer de 15 secondes'],
    ['Forward 30 seconds', 'Adelante 30 segundos', 'Avançar 30 segundos', 'Avancer de 30 secondes'],
    ['Seek', 'Buscar posición', 'Avançar', 'Position'],
    ['Play next', 'Siguiente', 'Próximo', 'Suivant'],
    ['Your volume', 'Tu volumen', 'Seu volume', 'Votre volume'],
    ['Tap to turn on sound', 'Toca para activar el sonido', 'Toque para ativar o som', 'Touchez pour activer le son'],
    ['In sync', 'Sincronizado', 'Sincronizado', 'Synchronisé'],
    ['Syncing…', 'Sincronizando…', 'Sincronizando…', 'Synchronisation…'],
    ['Nothing playing', 'Nada en reproducción', 'Nada tocando', 'Rien en lecture'],
    ['In the room', 'En la sala', 'Na sala', 'Dans le salon'],
    ['Swap sides', 'Cambiar lados', 'Trocar lados', 'Inverser'],
    ['Captions', 'Subtítulos', 'Legendas', 'Sous-titres'],
    ['Only you see these. Everyone else keeps their own setting.', 'Solo tú los ves. Cada quien elige los suyos.', 'Só você vê. Cada um escolhe as suas.', 'Vous seul les voyez. Chacun garde son propre réglage.'],
    ['Looking for captions…', 'Buscando subtítulos…', 'Procurando legendas…', 'Recherche des sous-titres…'],
    ['Off', 'Desactivados', 'Desligadas', 'Désactivés'],
    ['Auto-translate (by YouTube)', 'Traducción automática (de YouTube)', 'Tradução automática (do YouTube)', 'Traduction automatique (par YouTube)'],
    ['Spanish', 'Español', 'Espanhol', 'Espagnol'],
    ['English', 'Inglés', 'Inglês', 'Anglais'],
    ['Arabic', 'Árabe', 'Árabe', 'Arabe'],
    ['French', 'Francés', 'Francês', 'Français'],
    ['Portuguese', 'Portugués', 'Português', 'Portugais'],
    ['Urdu', 'Urdu', 'Urdu', 'Ourdou'],
    ['Turkish', 'Turco', 'Turco', 'Turc'],
    ['Indonesian', 'Indonesio', 'Indonésio', 'Indonésien'],
    ['This video has no captions on YouTube.', 'Este video no tiene subtítulos en YouTube.', 'Este vídeo não tem legendas no YouTube.', 'Cette vidéo n’a pas de sous-titres sur YouTube.'],
    ['Captions usually show up once the video is playing. Press play, then tap CC again.', 'Los subtítulos suelen aparecer cuando el video ya se está reproduciendo. Dale play y toca CC otra vez.', 'As legendas costumam aparecer quando o vídeo está tocando. Dê play e toque em CC de novo.', 'Les sous-titres apparaissent souvent une fois la vidéo lancée. Lancez-la puis touchez CC à nouveau.'],
    ['YouTube doesn’t list captions for this video. Many anime uploads have the subtitles built into the picture, so they show up on their own.', 'YouTube no tiene subtítulos para este video. Muchos animes ya traen los subtítulos en la imagen, así que aparecen solos.', 'O YouTube não lista legendas para este vídeo. Muitos animes já vêm com legenda na imagem, então ela aparece sozinha.', 'YouTube ne propose pas de sous-titres pour cette vidéo. Beaucoup d’animes ont les sous-titres intégrés à l’image.'],

    // ---- You tab ----
    ['You’re a guest', 'Eres invitado', 'Você é convidado', 'Vous êtes invité'],
    ['Create a free account to save favorite shows, see what you’ve listened to, keep your rooms and add friends.', 'Crea una cuenta gratis para guardar favoritos, ver tu historial, conservar tus salas y agregar amigos.', 'Crie uma conta grátis para salvar favoritos, ver seu histórico, guardar suas salas e adicionar amigos.', 'Créez un compte gratuit pour garder vos favoris, votre historique, vos salons et ajouter des amis.'],
    ['Create account', 'Crear cuenta', 'Criar conta', 'Créer un compte'],
    ['Edit', 'Editar', 'Editar', 'Modifier'],
    ['Save', 'Guardar', 'Salvar', 'Enregistrer'],
    ['Cancel', 'Cancelar', 'Cancelar', 'Annuler'],
    ['Profile saved', 'Perfil guardado', 'Perfil salvo', 'Profil enregistré'],
    ['Your character', 'Tu personaje', 'Seu personagem', 'Votre personnage'],
    ['Favorite shows', 'Programas favoritos', 'Programas favoritos', 'Émissions favorites'],
    ['Tap the heart on any show to save it here.', 'Toca el corazón en cualquier programa para guardarlo aquí.', 'Toque no coração de um programa para salvá-lo aqui.', 'Touchez le cœur d’une émission pour l’enregistrer ici.'],
    ['Friends', 'Amigos', 'Amigos', 'Amis'],
    ['Add by username', 'Agregar por usuario', 'Adicionar pelo usuário', 'Ajouter par nom d’utilisateur'],
    ['Friend\'s username', 'Usuario del amigo', 'Usuário do amigo', 'Nom d’utilisateur de l’ami'],
    ['Add', 'Agregar', 'Adicionar', 'Ajouter'],
    ['{} added', '{} agregado', '{} adicionado', '{} ajouté'],
    ['Join', 'Entrar', 'Entrar', 'Rejoindre'],
    ['Block', 'Bloquear', 'Bloquear', 'Bloquer'],
    ['Unblock', 'Desbloquear', 'Desbloquear', 'Débloquer'],
    ['Remove {}', 'Quitar a {}', 'Remover {}', 'Retirer {}'],
    ['● Online now', '● En línea', '● Online agora', '● En ligne'],
    ['@{} · hasn’t added you back', '@{} · aún no te agregó', '@{} · ainda não te adicionou', '@{} · ne vous a pas encore ajouté'],
    ['Add friends by their username. Once they add you back, you’ll see when they’re online.', 'Agrega amigos por su usuario. Cuando te agreguen también, verás cuándo están en línea.', 'Adicione amigos pelo usuário. Quando te adicionarem de volta, você verá quando estão online.', 'Ajoutez des amis par leur nom d’utilisateur. Quand ils vous ajoutent aussi, vous voyez quand ils sont en ligne.'],
    ['{} is online', '{} está en línea', '{} está online', '{} est en ligne'],
    ['In room {}', 'En la sala {}', 'Na sala {}', 'Dans le salon {}'],
    ['{} is blocked', '{} está bloqueado', '{} foi bloqueado', '{} est bloqué'],
    ['Dismiss', 'Cerrar', 'Fechar', 'Fermer'],
    ['Recently played', 'Reproducido recientemente', 'Tocados recentemente', 'Écoutés récemment'],
    ['Shows you play in a room will show up here.', 'Lo que reproduzcas en una sala aparecerá aquí.', 'O que você tocar numa sala aparece aqui.', 'Ce que vous lancez dans un salon apparaîtra ici.'],
    ['Your rooms', 'Tus salas', 'Suas salas', 'Vos salons'],
    ['Last here {}', 'Última vez {}', 'Última vez {}', 'Dernière visite {}'],
    ['Settings', 'Ajustes', 'Configurações', 'Réglages'],
    ['Language', 'Idioma', 'Idioma', 'Langue'],
    ['Content from', 'Contenido de', 'Conteúdo de', 'Contenu de'],
    ['Automatic ({})', 'Automático ({})', 'Automático ({})', 'Automatique ({})'],
    ['Showing content from {}', 'Mostrando contenido de {}', 'Mostrando conteúdo de {}', 'Contenu de : {}'],
    ['Change password', 'Cambiar contraseña', 'Alterar senha', 'Changer le mot de passe'],
    ['Current password', 'Contraseña actual', 'Senha atual', 'Mot de passe actuel'],
    ['Update password', 'Actualizar contraseña', 'Atualizar senha', 'Mettre à jour'],
    ['Password updated', 'Contraseña actualizada', 'Senha atualizada', 'Mot de passe mis à jour'],
    ['Friend alerts', 'Avisos de amigos', 'Alertas de amigos', 'Alertes amis'],
    ['Pop up when a friend comes online', 'Avisarme cuando un amigo se conecte', 'Avisar quando um amigo ficar online', 'M’alerter quand un ami se connecte'],
    ['Turn on phone alerts', 'Activar notificaciones', 'Ativar notificações', 'Activer les notifications'],
    ['Phone alerts are on', 'Notificaciones activadas', 'Notificações ativadas', 'Notifications activées'],
    ['Phone alerts are off in Settings', 'Las notificaciones están apagadas en Ajustes', 'As notificações estão desligadas nos Ajustes', 'Notifications désactivées dans les Réglages'],
    ['You only see friends who added you back. Alerts work while Huddle is open, even in the background.', 'Solo ves a los amigos que también te agregaron. Los avisos funcionan mientras Huddle esté abierto, incluso en segundo plano.', 'Você só vê amigos que te adicionaram de volta. Os alertas funcionam com o Huddle aberto, mesmo em segundo plano.', 'Vous ne voyez que les amis qui vous ont ajouté. Les alertes marchent tant que Huddle est ouvert, même en arrière-plan.'],
    ['Blocked people', 'Personas bloqueadas', 'Pessoas bloqueadas', 'Personnes bloquées'],
    ['You haven’t blocked anyone.', 'No has bloqueado a nadie.', 'Você não bloqueou ninguém.', 'Vous n’avez bloqué personne.'],
    ['Delete account', 'Eliminar cuenta', 'Excluir conta', 'Supprimer le compte'],
    ['This permanently deletes your account, favorites, history and friends. It can’t be undone.', 'Esto elimina para siempre tu cuenta, favoritos, historial y amigos. No se puede deshacer.', 'Isso apaga para sempre sua conta, favoritos, histórico e amigos. Não dá para desfazer.', 'Cela supprime définitivement votre compte, vos favoris, votre historique et vos amis. C’est irréversible.'],
    ['Type your password to confirm', 'Escribe tu contraseña para confirmar', 'Digite sua senha para confirmar', 'Saisissez votre mot de passe pour confirmer'],
    ['Delete my account', 'Eliminar mi cuenta', 'Excluir minha conta', 'Supprimer mon compte'],
    ['Delete your account for good?', '¿Eliminar tu cuenta para siempre?', 'Excluir sua conta de vez?', 'Supprimer votre compte pour de bon ?'],
    ['Buy Huddle a coffee', 'Invítale un café a Huddle', 'Pague um café para o Huddle', 'Offrez un café à Huddle'],
    ['One-time or monthly. It keeps Huddle free for everyone.', 'Una vez o cada mes. Así Huddle sigue gratis para todos.', 'Uma vez ou todo mês. Assim o Huddle segue grátis para todos.', 'Ponctuel ou mensuel. Huddle reste gratuit pour tous.'],
    ['Support', 'Apoyar', 'Apoiar', 'Soutenir'],
    ['Share Huddle', 'Compartir Huddle', 'Compartilhar o Huddle', 'Partager Huddle'],
    ['Show a QR code or send the link to a friend.', 'Muestra un código QR o envía el enlace a un amigo.', 'Mostre um QR code ou envie o link para um amigo.', 'Montrez un QR code ou envoyez le lien à un ami.'],
    ['Log out', 'Cerrar sesión', 'Sair', 'Se déconnecter'],
    ['Logged out', 'Sesión cerrada', 'Você saiu', 'Déconnecté'],
    ['Privacy & Terms', 'Privacidad y términos', 'Privacidade e termos', 'Confidentialité et conditions'],
    ['Owner dashboard', 'Panel del dueño', 'Painel do dono', 'Tableau de bord'],
    ['Users, live rooms, reports and bans', 'Usuarios, salas, reportes y bloqueos', 'Usuários, salas, denúncias e banimentos', 'Utilisateurs, salons, signalements et bannissements'],

    // ---- share ----
    ['Point a phone camera at the code to open Huddle.', 'Apunta la cámara de un teléfono al código para abrir Huddle.', 'Aponte a câmera do celular para o código para abrir o Huddle.', 'Visez le code avec l’appareil photo d’un téléphone pour ouvrir Huddle.'],
    ['Invite to room {}', 'Invitar a la sala {}', 'Convidar para a sala {}', 'Inviter dans le salon {}'],
    ['Friends can scan this with their phone camera to join your room.', 'Tus amigos pueden escanear esto con la cámara para entrar a tu sala.', 'Seus amigos podem escanear com a câmera para entrar na sua sala.', 'Vos amis peuvent scanner ceci avec leur caméra pour rejoindre votre salon.'],
    ['Copy link', 'Copiar enlace', 'Copiar link', 'Copier le lien'],
    ['Link copied', 'Enlace copiado', 'Link copiado', 'Lien copié'],
    ['Close', 'Cerrar', 'Fechar', 'Fermer'],
    ['Done', 'Listo', 'Pronto', 'Terminé'],
    ['Come listen with me on Huddle', 'Ven a escuchar conmigo en Huddle', 'Vem ouvir comigo no Huddle', 'Viens écouter avec moi sur Huddle'],
    ['Watch and listen together with friends on Huddle', 'Mira y escucha con amigos en Huddle', 'Assista e ouça com amigos no Huddle', 'Regardez et écoutez entre amis sur Huddle'],
    ['Copy this link:', 'Copia este enlace:', 'Copie este link:', 'Copiez ce lien :'],

    // ---- report and block ----
    ['Report', 'Reportar', 'Denunciar', 'Signaler'],
    ['Report {}', 'Reportar a {}', 'Denunciar {}', 'Signaler {}'],
    ['Block {}', 'Bloquear a {}', 'Bloquear {}', 'Bloquer {}'],
    ['Reports go privately to the owner of Huddle.', 'Los reportes llegan en privado al dueño de Huddle.', 'As denúncias vão em sigilo para o dono do Huddle.', 'Les signalements vont en privé au propriétaire de Huddle.'],
    ['Reason', 'Motivo', 'Motivo', 'Motif'],
    ['Harassment', 'Acoso', 'Assédio', 'Harcèlement'],
    ['Hate or threats', 'Odio o amenazas', 'Ódio ou ameaças', 'Haine ou menaces'],
    ['Sexual content', 'Contenido sexual', 'Conteúdo sexual', 'Contenu sexuel'],
    ['Spam', 'Spam', 'Spam', 'Spam'],
    ['Something else', 'Otra cosa', 'Outra coisa', 'Autre chose'],
    ['Anything else?', '¿Algo más?', 'Mais alguma coisa?', 'Autre chose ?'],
    ['Send report', 'Enviar reporte', 'Enviar denúncia', 'Envoyer'],
    ['Pick a reason', 'Elige un motivo', 'Escolha um motivo', 'Choisissez un motif'],
    ['Thanks. The owner will take a look.', 'Gracias. El dueño lo revisará.', 'Obrigado. O dono vai verificar.', 'Merci. Le propriétaire va regarder.'],
    ['Block this person', 'Bloquear a esta persona', 'Bloquear esta pessoa', 'Bloquer cette personne'],
    ['Block {}? They won’t be able to add you, see when you’re online, or join rooms you’re in.', '¿Bloquear a {}? No podrá agregarte, ver cuándo estás en línea ni entrar a tus salas.', 'Bloquear {}? A pessoa não poderá te adicionar, ver quando você está online nem entrar nas suas salas.', 'Bloquer {} ? Cette personne ne pourra plus vous ajouter, voir quand vous êtes en ligne ni rejoindre vos salons.'],
    ['Guests can’t be blocked. Report them instead.', 'Los invitados no se pueden bloquear. Mejor repórtalos.', 'Convidados não podem ser bloqueados. Denuncie.', 'Les invités ne peuvent pas être bloqués. Signalez-les plutôt.'],
    ['Sign up to block people.', 'Regístrate para poder bloquear.', 'Crie uma conta para bloquear.', 'Inscrivez-vous pour bloquer.'],

    // ---- sports ----
    ['Tap for highlights', 'Toca para ver lo mejor', 'Toque para os melhores momentos', 'Touchez pour les temps forts'],

    // ---- server messages ----
    ['Wrong username/email or password.', 'Usuario, correo o contraseña incorrectos.', 'Usuário, e-mail ou senha incorretos.', 'Identifiant ou mot de passe incorrect.'],
    ['Wrong password.', 'Contraseña incorrecta.', 'Senha incorreta.', 'Mot de passe incorrect.'],
    ['Your current password is wrong.', 'Tu contraseña actual es incorrecta.', 'Sua senha atual está errada.', 'Votre mot de passe actuel est incorrect.'],
    ['That username is taken.', 'Ese usuario ya existe.', 'Esse usuário já existe.', 'Ce nom d’utilisateur est pris.'],
    ['There’s already an account with that email. Try logging in.', 'Ya hay una cuenta con ese correo. Intenta iniciar sesión.', 'Já existe uma conta com esse e-mail. Tente entrar.', 'Un compte existe déjà avec cet e-mail. Essayez de vous connecter.'],
    ['That email doesn’t look right.', 'Ese correo no parece válido.', 'Esse e-mail não parece certo.', 'Cet e-mail ne semble pas valide.'],
    ['Passwords need at least 8 characters.', 'La contraseña necesita al menos 8 caracteres.', 'A senha precisa de pelo menos 8 caracteres.', 'Le mot de passe doit faire au moins 8 caractères.'],
    ['That password is too long.', 'Esa contraseña es demasiado larga.', 'Essa senha é longa demais.', 'Ce mot de passe est trop long.'],
    ['Usernames are 3–20 letters, numbers or underscores.', 'El usuario debe tener de 3 a 20 letras, números o guiones bajos.', 'O usuário deve ter de 3 a 20 letras, números ou sublinhados.', 'Le nom d’utilisateur fait 3 à 20 lettres, chiffres ou tirets bas.'],
    ['Please add a display name.', 'Agrega un nombre visible.', 'Adicione um nome de exibição.', 'Ajoutez un nom affiché.'],
    ['Please log in first.', 'Primero inicia sesión.', 'Entre primeiro.', 'Connectez-vous d’abord.'],
    ['Too many tries. Wait a few minutes and try again.', 'Demasiados intentos. Espera unos minutos y vuelve a intentar.', 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', 'Trop d’essais. Attendez quelques minutes et réessayez.'],
    ['This account has been suspended.', 'Esta cuenta fue suspendida.', 'Esta conta foi suspensa.', 'Ce compte a été suspendu.'],
    ['No one with that username.', 'No hay nadie con ese usuario.', 'Ninguém com esse usuário.', 'Personne avec ce nom d’utilisateur.'],
    ['That’s you!', '¡Ese eres tú!', 'Esse é você!', 'C’est vous !'],
    ['Type the email you signed up with.', 'Escribe el correo con el que te registraste.', 'Digite o e-mail do seu cadastro.', 'Saisissez l’e-mail de votre compte.'],
    ['Password reset by email isn’t set up yet. Ask the owner of Huddle for help.', 'El cambio de contraseña por correo aún no está listo. Pide ayuda al dueño de Huddle.', 'A troca de senha por e-mail ainda não está configurada. Peça ajuda ao dono do Huddle.', 'La réinitialisation par e-mail n’est pas encore configurée. Demandez de l’aide au propriétaire de Huddle.'],
    ['This reset link has expired or was already used. Ask for a new one.', 'Este enlace ya venció o ya se usó. Pide uno nuevo.', 'Este link expirou ou já foi usado. Peça um novo.', 'Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.'],
    ['Scores are unavailable right now.', 'Los marcadores no están disponibles ahora.', 'Os placares não estão disponíveis agora.', 'Les scores sont indisponibles pour le moment.'],
    ['YouTube search is not set up on this server', 'La búsqueda de YouTube no está configurada en este servidor', 'A busca do YouTube não está configurada neste servidor', 'La recherche YouTube n’est pas configurée sur ce serveur'],
    ['YouTube search failed', 'Falló la búsqueda en YouTube', 'A busca no YouTube falhou', 'La recherche YouTube a échoué'],
    ['Something went wrong', 'Algo salió mal', 'Algo deu errado', 'Une erreur s’est produite'],
    ['That didn’t work', 'Eso no funcionó', 'Não funcionou', 'Ça n’a pas marché'],
    ['Still loading, try again in a second', 'Todavía cargando, intenta en un segundo', 'Ainda carregando, tente em um segundo', 'Chargement en cours, réessayez dans une seconde'],
  ];

  // Never translate people's names, titles, chat or anything typed in.
  const SKIP = '[data-noi18n], .tile-title, .tile-sub, .msg-body, .msg-name, .np-title, .np-show, .spot-title, .spot-author, .spot-about, ' +
    '.ep-title, .ep-about, .q-title, .q-sub, .gm-name, .person-name, #modalTitle, #modalAuthor, #modalAbout, #miniTitle, #miniShow, ' +
    '#youName, #youHandle, #roomCode, .share-link, .li-title, textarea, script, style';
  const ATTRS = ['placeholder', 'aria-label', 'title'];

  const exact = {}, patterns = {};
  for (const [lang, col] of Object.entries(COLS)) {
    exact[lang] = new Map();
    patterns[lang] = [];
    for (const row of ROWS) {
      if (!row[col]) continue;
      if (row[0].includes('{}')) {
        const rx = new RegExp('^' + row[0].split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$');
        patterns[lang].push([rx, row[col]]);
      } else exact[lang].set(row[0], row[col]);
    }
  }

  let lang = 'en';
  try { lang = localStorage.getItem('huddle.lang') || ''; } catch (_) { /* private mode */ }
  if (!LANGS[lang]) lang = (String(navigator.language || 'en').slice(0, 2).toLowerCase());
  if (!LANGS[lang]) lang = 'en';

  function t(s) {
    if (lang === 'en' || typeof s !== 'string') return s;
    const key = s.trim().replace(/\s+/g, ' ');
    if (!key) return s;
    const wrap = (out) => s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0]; // keep surrounding spaces
    const hit = exact[lang].get(key);
    if (hit != null) return wrap(hit);
    for (const [rx, out] of patterns[lang]) {
      const m = key.match(rx);
      if (m) {
        let i = 1;
        return wrap(out.replace(/\{\}/g, () => { const v = m[i++]; return exact[lang].get(v) || v; }));
      }
    }
    return s;
  }

  // Remember each node's English so the language can change without reloading.
  const original = new WeakMap(); // text node -> English
  const written = new WeakMap();  // text node -> what we last wrote
  const skip = (node) => {
    const elm = node.nodeType === 1 ? node : node.parentElement;
    return !elm || (elm.closest(SKIP) && !elm.closest('#friendPop'));
  };

  function doText(node) {
    if (skip(node)) return;
    if (written.get(node) !== node.data) original.set(node, node.data); // new English text arrived
    const src = original.get(node);
    const next = t(src);
    if (node.data !== next) node.data = next;
    written.set(node, node.data);
  }
  function doAttrs(elm) {
    if (skip(elm)) return;
    for (const a of ATTRS) {
      if (!elm.hasAttribute(a)) continue;
      const store = 'data-en-' + a, cur = elm.getAttribute(a);
      if (elm.getAttribute('data-tr-' + a) !== cur) elm.setAttribute(store, cur); // new English value
      const next = t(elm.getAttribute(store));
      if (cur !== next) elm.setAttribute(a, next);
      elm.setAttribute('data-tr-' + a, next);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) n.nodeType === 3 ? doText(n) : doAttrs(n);
  }

  const observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });

  function apply() {
    document.documentElement.lang = lang;
    walk(document.body);
  }

  function setLang(next) {
    if (!LANGS[next]) return;
    lang = next;
    try { localStorage.setItem('huddle.lang', next); } catch (_) { /* ignore */ }
    apply();
  }

  // Dialogs the browser draws (confirm/prompt) can't be seen by the observer, so translate their text here.
  const nativeConfirm = window.confirm.bind(window), nativePrompt = window.prompt.bind(window);
  window.confirm = (msg) => nativeConfirm(t(String(msg)));
  window.prompt = (msg, def) => nativePrompt(t(String(msg)), def);

  apply();
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

  window.HuddleI18n = { t, setLang, get lang() { return lang; }, languages: LANGS };
})();
