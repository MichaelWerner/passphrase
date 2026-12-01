"""
Script to generate a passphrase from a list of 7776 words
The number of words that must be in the passphrase is read from a config file
The number can be provided on the command line to override the value from the config


The script resembles a diceware passphrase generator (https://www.eff.org/dice)

Some food for thought:
Number of words            Combinations              Crack time (1,000,000,000 guesses per second)  
3                                 470,184,984,576          8 minutes
4                           3,656,158,440,062,976         42 days
5                      28,430,288,029,929,701,376        901 years 
6                 221,073,919,720,733,357,899,776     70,102 centuries
"""

import secrets
import sys
from pathlib import Path
import yaml

SCRIPT_PATH = Path(__file__).resolve().parent
CONFIG_FILE = SCRIPT_PATH.joinpath("config.yaml")

def check_wordlist(wordlist):
    if not wordlist.is_file():
        sys.exit(f"{wordlist} not found")

    content = []
    with open (wordlist, "r", encoding="utf-8-sig") as file:
        for line in file:
            test = line.strip()
            #diceware files can have a number, a tab and the word
            #we need the word only so we grab the last element of the line
            #If there is only one element, we grab that, too
            #The first element and the last element are identical in this case
            if len(test) > 0:
                content.append(test.split()[-1])

    #must be exactly 7776 lines
    if len(content) != 7776:
        sys.exit(f"{wordlist} has {len(content)} lines, expected 7776.")

    #no line with a number only
    for word in content:
        if word.isdigit():
            sys.exit(f"{wordlist} has a line with a number but no word: '{word}'")

    #no duplicates
    seen = set()
    for word in content:
        if word in seen:
            sys.exit(f"{word} is a duplicate in {wordlist}")
        else:
            seen.add(word)    

    return content

def read_config():
    if not CONFIG_FILE.is_file():
        sys.exit(f"{CONFIG_FILE} not found")

    with open(CONFIG_FILE, "r",encoding="utf-8-sig") as f:
        config = yaml.safe_load(f) or {}

    keys=["diceware_list","diceware_path","passphrase_words"]
    for key in keys:
        if key not in config:
            sys.exit(f"Key '{key}' is not in {CONFIG_FILE}")

    return config

def create_passphrase(i_words, content):

    words=[]
    while len(words) < i_words:
        word = secrets.choice(content)

        #it is unlikely that a words is picked more than once
        #but you never know
        if word not in words:
            words.append(word)

    passphrase = "-".join(words)
    return passphrase

if __name__ == "__main__":
    config = read_config()
    number_of_words = config["passphrase_words"]
    diceware_path = config["diceware_path"]

    if not diceware_path:
        diceware_path = SCRIPT_PATH

    if not Path(diceware_path).is_absolute():
        sys.exit(f"The path '{diceware_path}' must be absolute")

    diceware_list = config["diceware_list"]    

    wordlist = Path(diceware_path) / diceware_list

    words = check_wordlist(wordlist)

    if len(sys.argv) > 1:
        number_of_words = sys.argv[1]

    try:
        number_of_words = int(number_of_words)
        if number_of_words > 0 and number_of_words <= 10:
            passphrase = create_passphrase(number_of_words, words)
            print("Your passphrase is (dashes are optional)", file=sys.stderr)
            print(passphrase)
        else:
            sys.exit(f"The number of words '{number_of_words}' must be between 1 and 10.")    
    except ValueError:
        sys.exit(f"'{number_of_words}' is not a valid integer.")
