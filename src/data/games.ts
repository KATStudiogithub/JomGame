import { Game } from '../types';

export const PWA_GAMES: Game[] = [
  {
    id: 'cyber-runner-pwa',
    title: 'Cyber Runner: Neon Pulse',
    slug: 'cyber-runner',
    price: 15.00,
    originalPrice: 25.00,
    category: 'Aksi',
    rating: 4.9,
    reviewsCount: 342,
    players: '1 Pemain (Leaderboard Global)',
    description: 'Game lari pantas bertemakan cyberpunk Kuala Lumpur 2088. Lompat, meluncur di atas rel tenaga, dan elak dron keselamatan.',
    longDescription: 'Alami kepantasan arked neo-KL! Cyber Runner direka khusus sebagai Progressive Web App moden dengan kadar bingkai 60FPS lancar. Menyokong kawalan skrin sentuh telefon pintar, papan kekunci fizikal, dan alat kawalan Bluetooth (gamepad). Boleh dimainkan sepenuhnya tanpa sambungan internet (100% Offline Mode) selepas pertama kali dilancarkan.',
    features: [
      '⚡ 100% Main Offline (Service Worker Cache)',
      '📱 Boleh pasang ke Skrin Utama (Add to Home Screen)',
      '🎮 Sokongan Alat Kawalan Gamepad & Skrin Sentuh',
      '💾 Simpanan Kemajuan Tempatan (IndexedDB & Cloud Save)',
      '🔊 Runut Bunyi Synthwave 8-Bit Asli'
    ],
    badge: 'Paling Laris 🔥',
    icon: '⚡',
    coverImage: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=800&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=600&q=80'
    ],
    fileSize: '3.8 MB',
    demoAvailable: true,
    demoType: 'cyber-runner'
  },
  {
    id: 'space-defender-pwa',
    title: 'Galactic Defender: Orbit Zero',
    slug: 'space-defender',
    price: 12.00,
    originalPrice: 19.90,
    category: 'Arcade',
    rating: 4.8,
    reviewsCount: 219,
    players: '1-2 Pemain (Co-op Tempatan)',
    description: 'Permainan tembak-menembak arked retro angkasa lepas. Pertahankan bumi daripada serangan armada makhluk asing galaksi!',
    longDescription: 'Kenang kembali era kegemilangan arcade 90-an dengan visual piksel beresolusi tinggi, kesan zarah moden, dan boss fight epik setiap 5 peringkat. Saiz muat turun yang sangat kompak bawah 4MB membolehkan game dimuatkan dalam masa kurang 1 saat!',
    features: [
      '🚀 Pertarungan Boss Menegangkan di 10 Sektor Galaksi',
      '🔥 Pelbagai Senjata: Laser Bertiga, Peluru Berpandu, Perisai Tenaga',
      '📦 Saiz Ringan Hanya 3.2MB (Jimat Data Kuota)',
      '📶 Sokong PWA Penuh dengan Kemas Kini Automatik',
      '📱 Main menegak (Portrait) atau melintang (Landscape)'
    ],
    badge: 'Pilihan Editor 🌟',
    icon: '👾',
    coverImage: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=600&q=80'
    ],
    fileSize: '3.2 MB',
    demoAvailable: true,
    demoType: 'space-defender'
  },
  {
    id: 'pixel-dungeon-pwa',
    title: 'Dungeon Rogue: Harta Karun Purba',
    slug: 'pixel-dungeon',
    price: 18.00,
    originalPrice: 29.00,
    category: 'RPG',
    rating: 4.95,
    reviewsCount: 450,
    players: '1 Pemain',
    description: 'Penerokaan dungeon procedural (roguelike) gaya retro. Cari senjata magik, lawan rangka purba, dan buka rahsia makam emas.',
    longDescription: 'Setiap sesi permainan menawarkan susun atur bilik dungeon yang baru secara rawak! Kumpul ramuan ajaib, naik taraf perisai kesateria, dan hadapi naga api di tingkat ke-50. Game disimpan secara automatik dalam peranti anda.',
    features: [
      '🏰 Peta Dungeon Dijana Secara Rawak (Replayability Tanpa Had)',
      '🛡️ Lebih 60 Barangan, Pedang & Skrol Sihir',
      '⚔️ Mod Permulaan Mudah dan Mod Hardcore Perma-Death',
      '🔋 Penggunaan Bateri Sangat Rendah untuk Telefon Pintar',
      '🏆 30 Pencapaian (Achievements) Boleh Dibuka'
    ],
    badge: 'Disyorkan 👑',
    icon: '⚔️',
    coverImage: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=800&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=600&q=80'
    ],
    fileSize: '4.6 MB',
    demoAvailable: true,
    demoType: 'space-defender'
  },
  {
    id: 'memory-matrix-pwa',
    title: 'Mind Maze: Teka-Teki Neon Zen',
    slug: 'memory-matrix',
    price: 8.00,
    originalPrice: 15.00,
    category: 'Teka-Teki',
    rating: 4.7,
    reviewsCount: 178,
    players: '1 Pemain',
    description: 'Latih fokus minda anda dengan teka-teki corak memori santai, muzik lofi tenangkan fikiran, dan visual geometri minimalis.',
    longDescription: 'Sesuai dimainkan semasa waktu rehat atau perjalanan harian. Tiada iklan yang menjengkelkan, tiada langganan bulanan—bayar sekali di ToyyibPay dan miliki selama-lamanya dalam format PWA.',
    features: [
      '🧠 120 Tahap Teka-Teki Otak Mencabar',
      '🎵 Runut Bunyi Relaksasi Audio Binaural Lofi',
      '🌙 Mod Gelap (Dark Mode) Melindungi Mata',
      '📶 Beroperasi Penuh di Luar Talian (Tanpa Wifi/Data)'
    ],
    icon: '🧩',
    coverImage: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=600&q=80'
    ],
    fileSize: '2.1 MB',
    demoAvailable: true,
    demoType: 'memory-puzzle'
  },
  {
    id: 'retro-kart-pwa',
    title: 'Kancil Turbo: Grand Prix Malaysia',
    slug: 'retro-kart',
    price: 15.00,
    originalPrice: 22.00,
    category: 'Retro',
    rating: 4.85,
    reviewsCount: 310,
    players: '1-4 Pemain',
    description: 'Lumba kereta kancil turbo dan wira moden merentasi litar ikonik Lebuhraya Karak, Putrajaya, dan Pulau Pinang!',
    longDescription: 'Game lumba arked 16-bit berinspirasikan game klasik SNES Mode 7. Gunakan power-up durian berapi, pelindung santan kelapa, dan nitro teh tarik untuk menewaskan lawan di garisan penamat!',
    features: [
      '🏎️ 8 Kenderaan Tempatan Boleh Diubahsuai',
      '🏁 6 Litar Perlumbaan Bertemakan Malaysia',
      '🎮 Kawalan Condong Telefon (Gyroscope) & Sentuhan',
      '🏆 Kejohanan Piala Merdeka & Time Attack'
    ],
    badge: 'Buatan Malaysia 🇲🇾',
    icon: '🏎️',
    coverImage: 'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=800&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=600&q=80'
    ],
    fileSize: '4.9 MB',
    demoAvailable: true,
    demoType: 'cyber-runner'
  },
  {
    id: 'solitaire-zen-pwa',
    title: 'Santai Solitaire: Edisi Nusantara',
    slug: 'solitaire-zen',
    price: 6.00,
    originalPrice: 10.00,
    category: 'Kasual',
    rating: 4.65,
    reviewsCount: 95,
    players: '1 Pemain',
    description: 'Permainan kad klasik dengan latar belakang alam semula jadi tropika, bunyi titisan hujan, dan motif batik moden.',
    longDescription: 'Permainan kasual paling digemari sepanjang zaman, kini dioptimumkan untuk peranti moden dalam format PWA tanpa sebarang iklan mengganggu. Muat turun sekali, main di mana-mana sahaja.',
    features: [
      '🎴 Rekaan Kad Batik Eksklusif & Tema Klasik',
      '↩️ Undos Tanpa Had & Petunjuk Pintar',
      '📊 Statistik Kemenangan & Rekod Masa Terpantas',
      '📴 Berfungsi 100% Tanpa Sambungan Rangkaian'
    ],
    icon: '🃏',
    coverImage: 'https://images.unsplash.com/photo-1534423861386-85a16f5d13fd?auto=format&fit=crop&w=800&q=80',
    screenshots: [
      'https://images.unsplash.com/photo-1534423861386-85a16f5d13fd?auto=format&fit=crop&w=600&q=80'
    ],
    fileSize: '1.9 MB',
    demoAvailable: true,
    demoType: 'memory-puzzle'
  }
];
