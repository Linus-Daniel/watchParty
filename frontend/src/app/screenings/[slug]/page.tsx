import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ScreeningPage from '@/components/screening/ScreeningPage';

export default async function Page({params}: {params:Promise<{slug:string}>}) {
  const {slug} = await params; return <><Header/><ScreeningPage key={slug} slug={slug}/><Footer/></>;
}
