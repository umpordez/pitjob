import { z } from 'zod';
import { readFacts } from '#core/parser/facts.js';
import type { Profile } from '#shared/profile.js';
import { countryName } from '#core/parser/country.js';
import { getJson } from '#core/crawler/http.js';
import { joinPlaces, pause, unique, validIn, toDate } from '../items.js';
import { toText } from '#core/crawler/text.js';
import type { FoundJob, Source } from '../types.js';

const API = 'https://www.getonbrd.com/api/v0/categories';
const CATEGORIES = ['programming', 'mobile-developer'];
const PER_PAGE = 100;
const PAGES = 3;

const places = z.object({
    data: z.array(z.object({ id: z.string() }))
}).nullish();

const job = z.object({
    id: z.string(),
    attributes: z.object({
        title: z.string(),
        description: z.string().nullish(),
        functions: z.string().nullish(),
        desirable: z.string().nullish(),
        remote_modality: z.string().nullish(),
        remote_zone: z.string().nullish(),
        countries: z.array(z.string()).nullish(),
        location_regions: places,
        location_tenants: places,
        min_salary: z.number().nullish(),
        max_salary: z.number().nullish(),
        published_at: z.number().nullish(),
        company: z.object({
            data: z.object({
                attributes: z.object({ name: z.string() })
            })
        }).nullish()
    }),
    links: z.object({ public_url: z.string() })
});

type Home = Pick<Profile, 'location' | 'known'>;

function isOpenTo({ location, known }: Home, places: string[]): boolean {
    const country = countryName(location);
    const { regions } = readFacts({
        title: '', company: '', description: '', location: places.join(', ')
    });
    return places.includes(country)
        || regions.some(region => known.regions.includes(region));
}

const placeName = (id: string) =>
    id.replace(/_/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());

export class GetOnBoard implements Source {
    readonly id = 'getonbrd';
    readonly label = 'Get on Board';
    readonly url = 'https://www.getonbrd.com';

    async find(
        profile: Profile, signal: AbortSignal
    ): Promise<FoundJob[]> {
        const jobs: FoundJob[] = [];
        for (const category of CATEGORIES) {
            for (let page = 1; page <= PAGES; page++) {
                const url = `${API}/${category}/jobs?per_page=${PER_PAGE}`
                    + `&page=${page}&expand=["company","location_regions",`
                    + '"location_tenants"]';
                const found = z.object({ data: z.array(z.unknown()) })
                    .parse(await getJson(url, signal));
                jobs.push(...this.parse(found, profile));
                if (found.data.length < PER_PAGE) {
                    break;
                }
                await pause(signal);
            }
        }
        return unique(jobs);
    }

    parse(data: unknown, home: Home): FoundJob[] {
        return validIn(job, data, 'data')
            .map(found => ({
                ...found,
                places: [
                    ...found.attributes.location_regions?.data ?? [],
                    ...found.attributes.location_tenants?.data ?? []
                ].map(place => placeName(place.id))
            }))
            .filter(({ attributes: { remote_modality }, places }) =>
                remote_modality === 'fully_remote'
                || (remote_modality === 'remote_local' && isOpenTo(home, places)))
            .map(({ id, attributes: found, links, places }) => ({
                external_id: id,
                url: links.public_url,
                title: found.title.trim(),
                company: found.company?.data.attributes.name.trim() ?? '',
                location: joinPlaces([
                    'Remote', found.remote_zone, ...places,
                    ...found.countries ?? []
                ]),
                salary: found.min_salary || found.max_salary
                    ? `USD ${[found.min_salary, found.max_salary]
                        .filter(Boolean).join(' - ')} a month`
                    : '',
                description: toText([
                    found.description, found.functions, found.desirable
                ].filter(Boolean).join('\n')),
                posted_on: toDate(found.published_at)
            }));
    }
}
