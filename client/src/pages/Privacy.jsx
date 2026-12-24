/* global __PRIVACY_ADMIN__, __PRIVACY_EMAIL__ */
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Button, useToast } from '../components/ui.jsx';
import { openConsentSettings } from '../lib/ads.js';
import { adsEnabled, reopenConsent, useConsent } from '../lib/consent.js';
import { scrollToTop } from '../lib/motion.js';

// Keep in sync with what the app really stores (server/src/store.js, engine.js, client/src/lib/storage.js).
const UPDATED = '24 grudnia 2026';
const ADMIN = __PRIVACY_ADMIN__;
const EMAIL = __PRIVACY_EMAIL__;

function Section({ title, children }) {
  return (
    <section className="mt-7">
      <h2 className="font-display text-[1.45rem] leading-tight">{title}</h2>
      <div className="mt-2 space-y-2.5 text-[15px] leading-relaxed text-ink/85 [&_a]:underline [&_a]:underline-offset-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">{children}</div>
    </section>
  );
}

const Ext = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

const Email = () => <a href={`mailto:${EMAIL}`}>{EMAIL}</a>;

export default function Privacy() {
  const toast = useToast();
  const consent = useConsent();
  useEffect(() => scrollToTop(true), []);

  const changeConsent = async () => {
    if (!(await openConsentSettings())) toast('Nie udało się otworzyć ustawień. Wyłącz bloker reklam i spróbuj ponownie.', 'error');
  };

  return (
    <div className="room min-h-dvh px-4 py-8 safe-top safe-bottom">
      <div className="relative w-full max-w-xl mx-auto">
        <Link to="/" className="kicker text-cream/60 inline-flex items-center gap-1.5 py-2 mb-2">
          <Icon name="back" size={14} /> Strona główna
        </Link>
        <article className="paper px-5 sm:px-8 pt-6 pb-9">
          <h1 className="font-display text-[2.3rem] leading-[0.95]">Polityka prywatności</h1>
          <p className="mt-2 font-mono text-xs text-ink/65">Obowiązuje od: {UPDATED}</p>

          <Section title="Kto odpowiada za Twoje dane">
            <p>
              Administratorem danych w grze Kozia Mafia jest <b>{ADMIN}</b>. W sprawach prywatności napisz na adres <Email />.
            </p>
          </Section>

          <Section title="Jakie dane przetwarzamy i po co">
            <p>Do gry nie trzeba zakładać konta ani podawać imienia, numeru telefonu czy adresu e-mail.</p>
            <ul>
              <li>
                <b>Pseudonim i przebieg gry</b> (rola, głosy, karty, wyniki mini-gier, wiadomości na czacie mafii, nazwa i hasło gry). Bez nich gra nie zadziała. Podstawa: wykonanie umowy, czyli udostępnienie Ci gry (art. 6 ust. 1 lit. b RODO).
              </li>
              <li>
                <b>Adres powiadomień Twojej przeglądarki</b>, jeśli włączysz powiadomienia. Służy tylko do wysyłania komunikatów z gry. Podstawa: Twoja zgoda (art. 6 ust. 1 lit. a RODO). Wycofasz ją, wyłączając powiadomienia w ustawieniach przeglądarki.
              </li>
              <li>
                <b>Adres IP i podstawowe dane techniczne połączenia</b>. Potrzebne do wyświetlenia strony, ochrony przed nadużyciami (np. limitu tworzonych gier) i usuwania awarii. Podstawa: nasz prawnie uzasadniony interes, czyli bezpieczeństwo serwisu (art. 6 ust. 1 lit. f RODO).
              </li>
            </ul>
            <p>Podanie danych jest dobrowolne, ale bez pseudonimu nie dołączysz do gry. Jako pseudonimu nie musisz używać prawdziwego nazwiska, a jako hasła gry nie ustawiaj hasła, którego używasz gdzie indziej.</p>
          </Section>

          <Section title="Kto widzi dane z gry">
            <p>
              Pseudonim i publiczne wydarzenia widzą wszyscy gracze w danej grze. Czat mafii widzi mafia. Osoba zarządzająca serwisem ma techniczny dostęp do całej gry, także do ról i czatu, więc nie wpisuj tam poufnych informacji.
            </p>
          </Section>

          <Section title="Jak długo je przechowujemy">
            <ul>
              <li>Dane gry usuwamy automatycznie po około 14 dniach od ostatniej aktywności w grze. Możesz poprosić o wcześniejsze usunięcie.</li>
              <li>Adres powiadomień usuwamy razem z grą albo wcześniej, gdy przestanie działać.</li>
              <li>Adres IP zapisany na potrzeby limitu tworzonych gier usuwamy w ciągu około 2 godzin. Dzienniki techniczne dostawców hostingu są przechowywane zgodnie z ich zasadami.</li>
            </ul>
          </Section>

          <Section title="Dane zapisane w Twoim telefonie">
            <p>
              W pamięci przeglądarki zapisujemy dane potrzebne do działania gry: Twoje miejsce w grze (dzięki temu odświeżenie strony Cię nie wylogowuje), ostatni stan gry informację, które ekrany już się pojawiły, oraz Twój wybór dotyczący plików cookie. Nie służą do śledzenia. Pozostają w telefonie, dopóki nie wyczyścisz danych strony w przeglądarce. Są niezbędne do działania gry, dlatego nie wymagają zgody.
            </p>
          </Section>

          <Section title="Statystyki i narzędzia analityczne">
            <p>Chcemy wiedzieć, ile osób korzysta ze strony i jak na nią trafia. Używamy do tego dwóch narzędzi:</p>
            <ul>
              <li>
                <b>Vercel Web Analytics</b> zbiera statystyki odwiedzin: czas wizyty, rodzaj otwartej podstrony (bez kodu gry), stronę, z której przychodzisz, przybliżoną lokalizację (kraj, region, miasto), typ urządzenia, system i przeglądarkę. Nie używa plików cookie. Odwiedzających rozróżnia na podstawie skrótu tworzonego z danych połączenia, który jest usuwany po 24 godzinach. <Ext href="https://vercel.com/docs/analytics/privacy-policy">Zasady prywatności Vercel Web Analytics</Ext>.
              </li>
              <li>
                <b>Google Search Console</b> pokazuje nam zbiorcze dane o tym, jak strona wypada w wyszukiwarce Google, np. wpisywane hasła, liczbę wyświetleń i kliknięć, kraj i typ urządzenia. Dane pochodzą z wyszukiwarki. Narzędzie nie zapisuje niczego w Twoim telefonie, a my nie widzimy, kto szukał. <Ext href="https://policies.google.com/privacy?hl=pl">Polityka prywatności Google</Ext>.
              </li>
            </ul>
            <p>Podstawa: nasz prawnie uzasadniony interes, czyli poznanie ruchu na stronie i jej ulepszanie (art. 6 ust. 1 lit. f RODO). Możesz się temu sprzeciwić, pisząc na <Email />.</p>
          </Section>

          {adsEnabled && (
            <Section title="Reklamy i zgoda">
              <p>
                Przed rozpoczęciem gry możemy wyświetlić reklamę z usługi Google AdSense. Google i inni dostawcy reklam używają plików cookie lub podobnych technologii, aby wyświetlać reklamy na podstawie Twoich wizyt na tej i innych stronach, mierzyć ich skuteczność i zapobiegać oszustwom. Mogą przy tym przetwarzać m.in. adres IP i identyfikatory urządzenia. Cookies reklamowe Google zapisane w naszej domenie (np. __gpi, __eoi) działają do 13 miesięcy. Czas dla pozostałych dostawców podaje okienko zgody Google, a pełną listę cookies Google znajdziesz <Ext href="https://business.safety.google/adscookies/">na tej stronie</Ext>.
              </p>
              <p>
                Podstawą personalizacji reklam jest Twoja zgoda (art. 6 ust. 1 lit. a RODO). Pytamy o nią przy pierwszym wejściu na stronę. Jeśli odmówisz, nie łączymy się z usługą reklamową i nie zobaczysz reklam. Jeśli się zgodzisz, Google zapyta jeszcze o szczegóły w osobnym okienku z listą dostawców. W obu przypadkach zagrasz tak samo. Zgodę możesz wycofać w każdej chwili przyciskiem poniżej lub „Cookies” na stronie głównej. Usuniemy wtedy cookies reklamowe zapisane w naszej domenie. Cookies w domenach Google i partnerów usuniesz w ustawieniach przeglądarki. Twój wybór pamiętamy przez 6 miesięcy, potem pytamy ponownie. Wycofanie nie wpływa na zgodność z prawem tego, co działo się wcześniej.
              </p>
              <Button type="button" className="w-full !mt-4" icon="shield" onClick={reopenConsent}>
                Zmień wybór cookies
              </Button>
              {consent === 'all' && (
                <Button type="button" variant="dark" className="w-full !mt-4" onClick={changeConsent}>
                  Szczegóły zgody w Google
                </Button>
              )}
              <ul className="pt-2">
                <li>
                  <Ext href="https://policies.google.com/technologies/partner-sites?hl=pl">Jak Google wykorzystuje dane ze stron partnerów</Ext>
                </li>
                <li>
                  <Ext href="https://adssettings.google.com">Ustawienia reklam Google</Ext>, gdzie wyłączysz reklamy spersonalizowane
                </li>
                <li>
                  <Ext href="https://www.aboutads.info">aboutads.info</Ext>, gdzie zrezygnujesz z personalizacji u innych dostawców
                </li>
              </ul>
            </Section>
          )}

          <Section title="Komu przekazujemy dane">
            <p>Nie sprzedajemy danych z gry. Korzystamy z dostawców, bez których serwis by nie działał:</p>
            <ul>
              <li>Vercel (strona internetowa i statystyki odwiedzin), Render (serwer gry) i MongoDB Atlas (baza danych),</li>
              <li>Google Search Console (zbiorcze statystyki wyszukiwania),</li>
              <li>dostawca powiadomień Twojej przeglądarki, np. Google, Apple lub Mozilla, jeśli włączysz powiadomienia{adsEnabled ? ',' : '.'}</li>
              {adsEnabled && <li>Google AdSense i dostawcy reklam wymienieni w okienku zgody.</li>}
            </ul>
            <p>
              Część z nich może przetwarzać dane poza Europejskim Obszarem Gospodarczym, zwłaszcza w USA. Odbywa się to na podstawie decyzji Komisji Europejskiej o odpowiednim poziomie ochrony albo standardowych klauzul umownych. O szczegóły możesz nas zapytać.
            </p>
          </Section>

          <Section title="Twoje prawa">
            <p>
              Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania i przeniesienia, a także prawo sprzeciwu wobec przetwarzania opartego na naszym uzasadnionym interesie. Zgodę możesz wycofać w każdej chwili. Napisz na <Email /> i podaj kod gry oraz pseudonim, żebyśmy mogli znaleźć Twoje dane.
            </p>
            <p>
              Możesz też złożyć skargę do <Ext href="https://uodo.gov.pl">Prezesa Urzędu Ochrony Danych Osobowych</Ext>.
            </p>
            <p>Role w grze losuje komputer. Nie podejmujemy automatycznie decyzji, które miałyby dla Ciebie skutki prawne.</p>
          </Section>

          <Section title="Dzieci">
            <p>Jeśli nie masz 16 lat, zgodę na przetwarzanie danych, np. na reklamy spersonalizowane, musi wyrazić lub zatwierdzić Twój rodzic albo opiekun.</p>
          </Section>

          <Section title="Zmiany polityki">
            <p>Gdy zmieni się sposób działania gry lub lista dostawców, zaktualizujemy tę stronę i datę na górze.</p>
          </Section>
        </article>
      </div>
    </div>
  );
}
