import { GalleryPhoto, NewsArticle } from '@/types';

export function seniorTrips(articles: NewsArticle[]): NewsArticle[] {
  return articles.filter(article => ['Paseos', 'Eventos'].includes(article.category))
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
}

export function newsCoverSlides(articles: NewsArticle[], trips: NewsArticle[]): NewsArticle[] {
  const featured = articles.filter(article => article.featured && !trips.some(trip => trip.id === article.id));
  const event = articles.filter(article => article.category === 'Eventos recientes')
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id))[0];
  const covers = [...featured, trips[0], event].filter((article): article is NewsArticle => Boolean(article));
  return covers.filter((article, index) => covers.findIndex(cover => cover.id === article.id) === index);
}

export function tripPhotos(articles: NewsArticle[], gallery: GalleryPhoto[], trip?: NewsArticle): GalleryPhoto[] {
  if (!trip) return [];
  const legacy = seniorTrips(articles).find(article => article.category === 'Eventos');
  return gallery.filter(photo => photo.newsArticleId === trip.id || (!photo.newsArticleId && trip.id === legacy?.id));
}
