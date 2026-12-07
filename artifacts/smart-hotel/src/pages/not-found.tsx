import { Link } from 'wouter';
import { Compass } from 'lucide-react';
import { useTitle } from '@/lib/hotel';

export default function NotFound() {
  useTitle('페이지를 찾을 수 없습니다');
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-background px-6 text-center">
      <div>
        <Compass className="mx-auto h-10 w-10 text-[#C9A66B]" />
        <h1 className="mt-4 font-display text-3xl font-bold text-[#142B45]">요청하신 페이지가 없습니다</h1>
        <p className="mt-2 text-sm text-muted-foreground">주소를 다시 확인하시거나 시작 화면으로 이동해 주세요.</p>
        <Link href="/" className="mt-6 inline-flex h-12 items-center rounded-xl bg-[#142B45] px-6 text-sm font-semibold text-[#F8F6F0]" data-testid="link-home-404">시작 화면으로</Link>
      </div>
    </div>
  );
}
