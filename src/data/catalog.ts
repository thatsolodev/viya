import { Album, Artist, Playlist, Track } from '../types/music';

// Empty initial arrays — populated live from Spotify discovery in PlayerContext
export const ARTISTS: Artist[] = [];
export const TRACKS: Track[] = [];
export const ALBUMS: Album[] = [];

export const LIKED_PLAYLIST_TEMPLATE: Playlist = {
  id: 'playlist-liked',
  title: 'Liked Songs',
  description: 'Your personal collection of favorite tracks.',
  creator: 'You',
  artworkUrl: '',
  accentColor: '#4F378B',
  trackIds: [],
  savesCount: '1',
  isPinned: true,
  category: 'user',
};

export const PLAYLISTS: Playlist[] = [LIKED_PLAYLIST_TEMPLATE];

export const SEARCH_GENRES = [
  { id: 'g1', title: 'Pop', color: '#1E3264', imageUrl: 'https://images.unsplash.com/photo-1614613535768-52750d529563?auto=format&fit=crop&w=400&q=80' },
  { id: 'g2', title: 'R&B', color: '#8D67AB', imageUrl: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?auto=format&fit=crop&w=400&q=80' },
  { id: 'g3', title: 'Indie', color: '#BA5D07', imageUrl: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=400&q=80' },
  { id: 'g4', title: 'Electronic', color: '#148A08', imageUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=400&q=80' },
  { id: 'g5', title: 'Jazz', color: '#503750', imageUrl: 'https://images.unsplash.com/photo-1511192336575-5a79af67a629?auto=format&fit=crop&w=400&q=80' },
  { id: 'g6', title: 'Hip-Hop', color: '#BC5900', imageUrl: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?auto=format&fit=crop&w=400&q=80' },
  { id: 'g7', title: 'Chill', color: '#477D95', imageUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=400&q=80' },
  { id: 'g8', title: 'Workout', color: '#283EA3', imageUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=400&q=80' },
];
