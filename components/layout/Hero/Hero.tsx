import { Suspense } from "react";
import { Pokemon } from "@/components/pokedex/Pokemon";
import Loader from "@/components/ui/Loader/Loader";

export default function Hero() {
    return (
        <section className='h-96'>
            <Suspense fallback={<Loader />}>
                <Pokemon />
            </Suspense>
        </section>
    )
}
