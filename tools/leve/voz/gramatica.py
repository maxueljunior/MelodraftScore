"""Item L26a1c (voice dictation, disposable branch): how music is dictated, as a machine of states over words. The
recognizer may only write what the machine accepts: an accidental only after a note, "tempos" only after "de dois".
Each state: what may come next (a group of words or a word) and the state after it; `ENDS` are where a phrase may end."""

GROUPS = dict(
    pt=dict(
        N='dó ré mi fá sol lá si', A='sustenido bemol natural bequadro', P='pontuada pontuado',
        F='semibreve mínima semínima colcheia semicolcheia mínimas semínimas colcheias semicolcheias semibreves',
        FS='mínimas semínimas colcheias semicolcheias semibreves',
        COUNT='duas dois três quatro cinco seis sete oito', NUM='um dois três quatro cinco seis sete oito nove dez onze doze vinte',
        BEATS='um dois três quatro meio', LEAD='então agora depois aí e vem hum bota põe coloca escreve começa mais outra outro',
        ART='um uma o a', TEMPO='tempo tempos'),
    en=dict(
        N='c d e f g a b', A='sharp flat natural', P='dotted',
        F='whole half quarter eighth sixteenth quarters eighths sixteenths halves', FS='quarters eighths sixteenths halves',
        COUNT='two three four five six seven eight', NUM='one two three four five six seven eight nine ten eleven twelve twenty',
        BEATS='one two three four', LEAD='then now and next um put write add okay so', ART='a an the one', TEMPO='beat beats'),
)
STATES = dict(
    pt=dict(
        start='LEAD:start com:start ART:art N:note F:figure pausa:rest silêncio:rest acorde:chord tercina:triplet COUNT:count em:em não:fix digo:fix era:fix na:actually quer:mean '
        'o:the apaga:erase desfaz:erase tira:erase repete:repeat de:again mais:more toca:play espera:wait continua:end sobe:octave desce:octave uma:octave2 vai:go volta:go',
        art='N:note F:figure pausa:rest acorde:chord tercina:triplet',
        note='N:note A:sharp F:figure e:and de:of em:em ART:art pausa:rest COUNT:count acorde:chord depois:start agora:start aí:start aqui:end aí:end por:please tercina:triplet',
        sharp='N:note F:figure e:and de:of em:em ART:art pausa:rest COUNT:count acorde:chord depois:start agora:start aí:start aqui:end aí:end por:please tercina:triplet',
        figure='P:dotted N:note de:em em:em e:and ART:art pausa:rest depois:start',
        dotted='N:note de:em em:em e:and ART:art pausa:rest depois:start',
        em='N:note', count='FS:figure', rest='de:of F:restfigure e:and N:note ART:art depois:start agora:start', restfigure='P:end2 e:and N:note depois:start ART:art',
        please='favor:end',
        end2='e:and N:note ART:art depois:start', chord='de:chord com:chord F:chord N:note', triplet='de:triplet em:em F:figure N:note',
        of='BEATS:beats F:figure um:beats', beats='TEMPO:time', time='e:andhalf N:note ART:art depois:start agora:start aí:start pausa:rest em:em',
        andhalf='meio:end2 N:note ART:art F:figure pausa:rest depois:start aí:start', **{'and': 'N:note F:figure ART:art COUNT:count pausa:rest depois:start aí:start agora:start acorde:chord tercina:triplet vem:start'},
        fix='não:fix era:fix é:fix digo:fix ART:fixart N:fixed quer:mean na:actually', fixart='N:fixed', fixed='A:end', mean='dizer:fix', actually='verdade:fix',
        the='N:thenote', thenote='é:is era:is', **{'is': 'A:end'},
        erase='isso:end essa:end esse:end tudo:end o:last a:last', last='último:end última:end', repeat='isso:end esse:bar o:bar', bar='compasso:end',
        again='novo:end', more='uma:time2', time2='vez:end', play='desde:here daqui:end isso:end aqui:end', here='aqui:end', wait='aí:end',
        octave='uma:eighth', octave2='oitava:side', eighth='oitava:side', side='acima:end abaixo:end',
        go='pro:tobar para:tothe no:tobar ao:tobar', tothe='o:tobar', tobar='compasso:number', number='NUM:end', end=''),
    en=dict(
        start='LEAD:start with:start ART:art N:note F:figure P:dot rest:rest chord:chord triplet:triplet triplets:triplet COUNT:count no:fix sorry:fix actually:fix i:mean was:fix '
        'the:the delete:erase undo:erase scratch:erase repeat:repeat again:end play:play wait:end continue:end up:octave down:octave an:octave2 go:go back:back start:start',
        art='N:note F:figure P:dot rest:rest chord:chord triplet:triplet',
        note='N:note A:sharp F:figure P:dot and:and for:of ART:art rest:rest COUNT:count chord:chord then:start now:start here:end there:end please:end triplet:triplet',
        sharp='N:note F:figure P:dot and:and for:of ART:art rest:rest COUNT:count chord:chord then:start now:start here:end there:end please:end triplet:triplet',
        dot='F:figure', figure='note:named notes:named rest:rest rests:rest N:note and:and on:em ART:art then:start chord:chord triplet:triplet triplets:triplet',
        named='triplet:triplet triplets:triplet rest:rest N:note and:and on:em ART:art then:start', em='N:note', count='FS:figure F:figure notes:named', rest='for:of and:and N:note F:figure P:dot ART:art then:start',
        chord='of:chord with:chord N:note', triplet='of:triplet N:note F:figure', of='BEATS:beats a:beats half:halfa', halfa='a:beats', beats='TEMPO:time and:andhalfa', andhalfa='a:halfb', halfb='half:beats',
        time='and:and N:note F:figure P:dot ART:art then:start', **{'and': 'N:note F:figure P:dot ART:art COUNT:count rest:rest then:start now:start'},
        fix='it:fix that:fix was:fix i:mean ART:fixart N:fixed', fixart='N:fixed', fixed='A:end', mean='mean:fix meant:fix', the='N:thenote', thenote='is:is was:is', **{'is': 'A:end'},
        erase='that:end it:end this:end the:last', last='last:note2', note2='note:end one:end', repeat='that:end this:bar the:bar it:end', bar='measure:end bar:end',
        play='from:here it:end that:end', here='here:end', octave='an:eighth', octave2='octave:side', eighth='octave:end', side='up:end down:end higher:end lower:end',
        go='back:back to:tobar', back='to:tobar', tobar='the:tobar measure:number bar:number', number='NUM:end', end=''),
)
ENDS = dict(
    pt='note sharp figure dotted rest restfigure end2 time fixed end erase repeat play wait side'.split(),
    en='note sharp figure named rest time fixed end erase repeat play octave side'.split(),
)


class Grammar:
    def __init__(self, lang):
        groups, self.ends = {k: v.split() for k, v in GROUPS[lang].items()}, set(ENDS[lang])
        self.next = {}
        for state, moves in STATES[lang].items():
            into = self.next[state] = {}
            for move in moves.split():
                name, to = move.split(':')
                for word in groups.get(name, [name]):
                    into.setdefault(word, set()).add(to)
        self.words = sorted({word for moves in self.next.values() for word in moves})

    def after(self, states, word):
        return frozenset(to for state in states for to in self.next[state].get(word, ()))

    def allowed(self, states):
        return {word for state in states for word in self.next[state]}

    def ends_at(self, states):
        return bool(self.ends & states)

    def accepts(self, text):
        states = frozenset(['start'])
        for word in text.split():
            states = self.after(states, word)
            if not states:
                return False
        return self.ends_at(states)
