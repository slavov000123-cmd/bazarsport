import {publicReport, type PredictionPayload, type ResultPayload} from '@/lib/editorial';
import PredictionsView from './PredictionsView';
export const dynamic = 'force-dynamic';
export const metadata = {title:'BAZARSPORT · Predictions / Прогнози'};
export default async function PredictionsPage({searchParams}: {searchParams: Promise<{category?: string | string[]}>}){
 const query = (await searchParams).category;
 const category = query === 'corner-hunter' ? 'elite' : query === 'bet-strike' ? 'quantbet' : undefined;
 let report: Awaited<ReturnType<typeof publicReport>> | null = null;
 try {report = await publicReport();} catch {}
 if (category && report) {
  const predictions = report.predictions.filter(p => (p.payload as PredictionPayload).category === category);
  const ids = new Set(predictions.map(p => p.id));
  const results = report.results.filter(r => ids.has((r.payload as ResultPayload).predictionId));
  report = {...report, predictions, results};
 }
 return <PredictionsView report={report} category={category}/>;
}
