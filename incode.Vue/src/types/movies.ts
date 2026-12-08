// 電影（對照 incode.MVC/Dtos/Movies/*）
import type { IsoDate } from "@/types/api";

/** 後端 MovieSummaryDto：圖片只有 TMDB 相對路徑，以 utils/movie.ts 的 tmdbImage() 組成網址 */
export interface MovieSummary {
  id: number;
  title: string;
  originalTitle: string | null;
  posterPath: string | null;
  /** 台灣上映日（查不到時為全球首映日） */
  releaseDate: IsoDate | null;
  voteAverage: number;
}

/** 後端 MovieCastDto */
export interface MovieCast {
  name: string;
  character: string | null;
  profilePath: string | null;
}

/** 後端 MovieDetailDto */
export interface MovieDetail extends MovieSummary {
  backdropPath: string | null;
  overview: string | null;
  /** 片長（分鐘） */
  runtime: number | null;
  genres: string[];
  directors: string[];
  cast: MovieCast[];
  /** 預告片的 YouTube 影片代碼 */
  trailerYoutubeKey: string | null;
}
