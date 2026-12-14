import re
import nltk

from nltk.corpus import stopwords
from nltk.stem import WordNetLemmatizer


# Preserve important negation words
NEGATION_WORDS = {"not", "no", "nor"}

_FALLBACK_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
    "he", "in", "is", "it", "its", "of", "on", "that", "the", "to", "was",
    "were", "will", "with", "this", "when", "where", "which", "who", "whom",
}


def _load_stopwords():
    try:
        words = set(stopwords.words("english"))
    except LookupError:
        words = set(_FALLBACK_STOPWORDS)
    return words - NEGATION_WORDS


# Load stopwords safely without breaking startup if NLTK corpora are missing
stop_words = _load_stopwords()

# Initialize lemmatizer
lemmatizer = WordNetLemmatizer()


def _safe_lemmatize(word):
    try:
        return lemmatizer.lemmatize(word)
    except LookupError:
        return word


def preprocess_text(text):

    if not isinstance(text, str):
        text = str(text)

    # 1. Convert to lowercase
    text = text.lower()

    # 2. Remove special characters and numbers
    text = re.sub(r"[^a-zA-Z\s]", " ", text)

    # 3. Tokenization
    tokens = text.split()

    # 4. Stopword removal and lemmatization
    cleaned_tokens = []

    for word in tokens:

        if word not in stop_words:

            cleaned_word = _safe_lemmatize(word)

            cleaned_tokens.append(cleaned_word)

    # 5. Return cleaned text
    return " ".join(cleaned_tokens)