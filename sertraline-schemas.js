/* Generated from Sertraline reference schemas; edit source docs and regenerate. */
(function(root){"use strict";root.SertralineSchemas={
  "source": "Minecraft Wiki Data component format and Data components (through Java Edition 26.3), supplemented by Sertraline reference schemas for supported legacy formats",
  "wikiVersion": "26.3",
  "schemaVersion": 2,
  "components": {
    "attribute_modifiers": {
      "key": "attribute_modifiers",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "amount",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "double"
            }
          },
          {
            "key": "show_in_tooltip",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "maxExclusive": 12104
            }
          },
          {
            "key": "display",
            "required": false,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "type",
                  "required": false,
                  "descriptor": {
                    "kind": "enum",
                    "options": [
                      "add_value",
                      "default",
                      "hidden",
                      "override"
                    ]
                  }
                },
                {
                  "key": "value",
                  "required": false,
                  "descriptor": {
                    "kind": "text"
                  }
                }
              ]
            },
            "version": {
              "min": 12106
            }
          },
          {
            "key": "id",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "min": 12100
            }
          },
          {
            "key": "name",
            "required": true,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "maxExclusive": 12100
            }
          },
          {
            "key": "uuid",
            "required": true,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "maxExclusive": 12100
            }
          },
          {
            "key": "operation",
            "required": true,
            "descriptor": {
              "kind": "enum",
              "options": [
                "add_value",
                "add_multiplied_base",
                "add_multiplied_total"
              ]
            }
          },
          {
            "key": "slot",
            "required": false,
            "descriptor": {
              "kind": "enum",
              "options": [
                "any",
                "hand",
                "mainhand",
                "offhand",
                "armor",
                "head",
                "chest",
                "legs",
                "feet",
                "body"
              ]
            }
          },
          {
            "key": "type",
            "required": true,
            "descriptor": {
              "kind": "enum",
              "options": [
                "armor",
                "armor_toughness",
                "attack_damage",
                "attack_knockback",
                "attack_speed",
                "block_break_speed",
                "block_interaction_range",
                "burning_time",
                "camera_distance",
                "entity_interaction_range",
                "explosion_knockback_resistance",
                "fall_damage_multiplier",
                "flying_speed",
                "follow_range",
                "gravity",
                "jump_strength",
                "knockback_resistance",
                "luck",
                "max_absorption",
                "max_health",
                "mining_efficiency",
                "movement_efficiency",
                "movement_speed",
                "oxygen_bonus",
                "safe_fall_distance",
                "scale",
                "spawn_reinforcements",
                "sneaking_speed",
                "step_height",
                "submerged_mining_speed",
                "sweeping_damage_ratio",
                "tempt_range",
                "water_movement_efficiency",
                "waypoint_transmit_range",
                "waypoint_receive_range"
              ]
            }
          }
        ]
      },
      "aliases": [
        "attribute",
        "attributes",
        "modifiers",
        "attr"
      ]
    },
    "banner_patterns": {
      "key": "banner_patterns",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "color",
            "required": true,
            "descriptor": {
              "kind": "color"
            }
          },
          {
            "key": "pattern",
            "required": true,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "asset_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "translation_key",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    }
                  ]
                }
              ]
            }
          }
        ]
      },
      "aliases": [
        "banner",
        "patterns",
        "banner_design"
      ]
    },
    "base_color": {
      "key": "base_color",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "color"
      ]
    },
    "bees": {
      "key": "bees",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "entity_data",
            "required": false,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "id",
                  "required": true,
                  "descriptor": {
                    "kind": "text"
                  }
                },
                {
                  "key": "*",
                  "descriptor": {
                    "kind": "any"
                  }
                }
              ]
            }
          },
          {
            "key": "min_ticks_in_hive",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          },
          {
            "key": "ticks_in_hive",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          }
        ]
      },
      "aliases": [
        "bee",
        "bee_nest"
      ]
    },
    "block_entity_data": {
      "key": "block_entity_data",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "id",
            "required": true,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "*",
            "descriptor": {
              "kind": "any"
            }
          }
        ]
      },
      "aliases": [
        "block_entity",
        "block_data",
        "tile_entity"
      ]
    },
    "block_state": {
      "key": "block_state",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "map",
        "value": {
          "kind": "any"
        }
      },
      "aliases": [
        "state",
        "block_variant"
      ]
    },
    "blocks_attacks": {
      "key": "blocks_attacks",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "block_delay_seconds",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "positive": true
          },
          {
            "key": "block_sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "bypassed_by",
            "required": false,
            "descriptor": {
              "kind": "enum",
              "options": [
                "always_hurts_ender_dragons",
                "always_kills_armor_stands",
                "always_most_significant_fall",
                "always_triggers_silverfish",
                "avoids_guardian_thorns",
                "burn_from_stepping",
                "burns_armor_stands",
                "bypasses_armor",
                "bypasses_cooldown",
                "bypasses_effects",
                "bypasses_enchantments",
                "bypasses_invulnerability",
                "bypasses_resistance",
                "bypasses_shield",
                "bypasses_wolf_armor",
                "can_break_armor_stand",
                "damages_helmet",
                "ignites_armor_stands",
                "is_drowning",
                "is_explosion",
                "is_fall",
                "is_fire",
                "is_freezing",
                "is_lightning",
                "is_player_attack",
                "is_projectile",
                "mace_smash",
                "no_anger",
                "no_impact",
                "no_knockback",
                "panic_causes",
                "panic_environmental_causes",
                "witch_resistant_to",
                "wither_immune_to"
              ]
            },
            "version": {
              "min": 12105
            }
          },
          {
            "key": "damage_reductions",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "object",
                "fields": [
                  {
                    "key": "base",
                    "required": true,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "float"
                    }
                  },
                  {
                    "key": "factor",
                    "required": true,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "float"
                    }
                  },
                  {
                    "key": "horizontal_blocking_angle",
                    "required": false,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "float"
                    },
                    "version": {
                      "min": 12105
                    }
                  },
                  {
                    "key": "type",
                    "required": false,
                    "descriptor": {
                      "kind": "union",
                      "options": [
                        {
                          "kind": "text"
                        },
                        {
                          "kind": "list",
                          "item": {
                            "kind": "text"
                          }
                        }
                      ]
                    }
                  }
                ]
              }
            }
          },
          {
            "key": "disable_cooldown_scale",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "positive": true
          },
          {
            "key": "disabled_sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "item_damage",
            "required": false,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "base",
                  "required": true,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                },
                {
                  "key": "factor",
                  "required": true,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                },
                {
                  "key": "threshold",
                  "required": true,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                }
              ]
            }
          }
        ]
      },
      "aliases": [
        "blocking",
        "shield"
      ]
    },
    "break_sound": {
      "key": "break_sound",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "union",
        "options": [
          {
            "kind": "text"
          },
          {
            "kind": "object",
            "fields": [
              {
                "key": "sound_id",
                "required": true,
                "descriptor": {
                  "kind": "text"
                }
              },
              {
                "key": "range",
                "required": false,
                "descriptor": {
                  "kind": "number",
                  "numberType": "float"
                }
              }
            ]
          }
        ]
      },
      "aliases": [
        "break_sfx",
        "break_audio"
      ]
    },
    "bucket_entity_data": {
      "key": "bucket_entity_data",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "BucketVariantTag",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            },
            "version": {
              "maxExclusive": 12105
            }
          },
          {
            "key": "type",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "maxExclusive": 12105
            }
          },
          {
            "key": "Glowing",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "Health",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            }
          },
          {
            "key": "Invulnerable",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "NoAi",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "NoGravity",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "Silent",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "Age",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            },
            "optional": true
          },
          {
            "key": "HuntingCooldown",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "long"
            },
            "optional": true
          }
        ]
      },
      "aliases": [
        "bucket_entity",
        "bucket_data"
      ]
    },
    "bundle_contents": {
      "key": "bundle_contents",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "object",
          "fields": [
            {
              "key": "id",
              "required": false,
              "descriptor": {
                "kind": "text"
              }
            },
            {
              "key": "components",
              "required": false,
              "descriptor": {
                "kind": "map",
                "value": {
                  "kind": "any"
                }
              }
            },
            {
              "key": "count",
              "required": false,
              "descriptor": {
                "kind": "number",
                "numberType": "int"
              }
            }
          ]
        }
      },
      "aliases": [
        "bundle",
        "bundle_items"
      ]
    },
    "container": {
      "key": "container",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "object",
          "fields": [
            {
              "key": "item",
              "required": true,
              "descriptor": {
                "kind": "object",
                "fields": [
                  {
                    "key": "id",
                    "required": false,
                    "descriptor": {
                      "kind": "text"
                    }
                  },
                  {
                    "key": "components",
                    "required": false,
                    "descriptor": {
                      "kind": "map",
                      "value": {
                        "kind": "any"
                      }
                    }
                  },
                  {
                    "key": "count",
                    "required": false,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "int"
                    }
                  }
                ]
              }
            },
            {
              "key": "slot",
              "required": true,
              "descriptor": {
                "kind": "number",
                "numberType": "int"
              }
            }
          ]
        }
      },
      "aliases": [
        "container_data"
      ]
    },
    "container_loot": {
      "key": "container_loot",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "loot_table",
            "required": true,
            "descriptor": {
              "kind": "enum",
              "options": [
                "minecraft:chests/ancient_city"
              ]
            }
          },
          {
            "key": "seed",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "long"
            }
          }
        ]
      },
      "aliases": [
        "loot",
        "loot_table"
      ]
    },
    "can_break": {
      "key": "can_break",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "show_in_tooltip",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "maxExclusive": 12104
            }
          },
          {
            "key": "blocks",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "list",
                  "item": {
                    "kind": "text"
                  }
                }
              ]
            }
          },
          {
            "key": "components",
            "required": false,
            "descriptor": {
              "kind": "map",
              "keyType": "STRING",
              "value": {
                "kind": "any"
              }
            }
          },
          {
            "key": "nbt",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "map",
                  "keyType": "STRING",
                  "value": {
                    "kind": "any"
                  }
                }
              ]
            }
          },
          {
            "key": "predicates",
            "required": false,
            "descriptor": {
              "kind": "any"
            }
          },
          {
            "key": "state",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "map",
                  "value": {
                    "kind": "object",
                    "fields": [
                      {
                        "key": "min",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      },
                      {
                        "key": "max",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      }
                    ]
                  }
                }
              ]
            }
          }
        ]
      },
      "aliases": [
        "breakable",
        "can_break_blocks"
      ]
    },
    "can_place_on": {
      "key": "can_place_on",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "show_in_tooltip",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "maxExclusive": 12104
            }
          },
          {
            "key": "blocks",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "list",
                  "item": {
                    "kind": "text"
                  }
                }
              ]
            }
          },
          {
            "key": "components",
            "required": false,
            "descriptor": {
              "kind": "map",
              "keyType": "STRING",
              "value": {
                "kind": "any"
              }
            }
          },
          {
            "key": "nbt",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "map",
                  "keyType": "STRING",
                  "value": {
                    "kind": "any"
                  }
                }
              ]
            }
          },
          {
            "key": "predicates",
            "required": false,
            "descriptor": {
              "kind": "any"
            }
          },
          {
            "key": "state",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "map",
                  "value": {
                    "kind": "object",
                    "fields": [
                      {
                        "key": "min",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      },
                      {
                        "key": "max",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      }
                    ]
                  }
                }
              ]
            }
          }
        ]
      },
      "aliases": [
        "placeable",
        "can_place_blocks"
      ]
    },
    "charged_projectiles": {
      "key": "charged_projectiles",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "object",
          "fields": [
            {
              "key": "id",
              "required": false,
              "descriptor": {
                "kind": "text"
              }
            },
            {
              "key": "components",
              "required": false,
              "descriptor": {
                "kind": "map",
                "value": {
                  "kind": "any"
                }
              }
            },
            {
              "key": "count",
              "required": false,
              "descriptor": {
                "kind": "number",
                "numberType": "int"
              }
            }
          ]
        }
      },
      "aliases": [
        "charged",
        "projectiles",
        "loaded_projectiles"
      ]
    },
    "consumable": {
      "key": "consumable",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "animation",
            "required": false,
            "descriptor": {
              "kind": "enum",
              "options": [
                "none",
                "eat",
                "drink",
                "block",
                "bow",
                "brush",
                "crossbow",
                "spear",
                "trident",
                "spyglass",
                "toot_horn",
                "(VER:>12104)bundle"
              ]
            }
          },
          {
            "key": "consume_seconds",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "positive": true
          },
          {
            "key": "has_consume_particles",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "on_consume_effects",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "object",
                "fields": [
                  {
                    "key": "type",
                    "required": true,
                    "descriptor": {
                      "kind": "enum",
                      "options": []
                    }
                  },
                  {
                    "key": "effects",
                    "required": false,
                    "descriptor": {
                      "kind": "text"
                    }
                  },
                  {
                    "key": "probability",
                    "required": false,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "float"
                    },
                    "percentage": true
                  },
                  {
                    "key": "sound",
                    "required": false,
                    "descriptor": {
                      "kind": "union",
                      "options": [
                        {
                          "kind": "text"
                        },
                        {
                          "kind": "object",
                          "fields": [
                            {
                              "key": "sound_id",
                              "required": false,
                              "descriptor": {
                                "kind": "text"
                              }
                            },
                            {
                              "key": "range",
                              "required": false,
                              "descriptor": {
                                "kind": "number",
                                "numberType": "float"
                              }
                            }
                          ]
                        }
                      ]
                    },
                    "optional": true
                  },
                  {
                    "key": "diameter",
                    "required": false,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "float"
                    }
                  },
                  {
                    "key": "directional_particles",
                    "descriptor": {
                      "kind": "boolean"
                    },
                    "required": false,
                    "version": {
                      "min": "26.3"
                    }
                  }
                ]
              }
            }
          }
        ]
      },
      "aliases": [
        "consumable_item",
        "use_item"
      ]
    },
    "custom_data": {
      "key": "custom_data",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "union",
        "options": [
          {
            "kind": "map",
            "keyType": "STRING",
            "value": {
              "kind": "any"
            }
          },
          {
            "kind": "text"
          }
        ]
      },
      "aliases": [
        "custom_nbt",
        "component",
        "data"
      ]
    },
    "custom_model_data": {
      "key": "custom_model_data",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "flags",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "boolean"
              }
            }
          },
          {
            "key": "floats",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "number",
                "numberType": "float"
              }
            }
          },
          {
            "key": "strings",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              }
            }
          },
          {
            "key": "colors",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "number",
                "numberType": "int"
              }
            }
          }
        ]
      },
      "aliases": [
        "model_data",
        "model",
        "cmd"
      ]
    },
    "custom_name": {
      "key": "custom_name",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "name",
        "displayname",
        "display_name",
        "title",
        "label"
      ]
    },
    "damage": {
      "key": "damage",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int"
      },
      "aliases": [
        "durability",
        "item_damage"
      ]
    },
    "damage_resistant": {
      "key": "damage_resistant",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "types",
            "required": true,
            "descriptor": {
              "kind": "enum",
              "options": [
                "always_hurts_ender_dragons",
                "always_kills_armor_stands",
                "always_most_significant_fall",
                "always_triggers_silverfish",
                "avoids_guardian_thorns",
                "burn_from_stepping",
                "burns_armor_stands",
                "bypasses_armor",
                "bypasses_cooldown",
                "bypasses_effects",
                "bypasses_enchantments",
                "bypasses_invulnerability",
                "bypasses_resistance",
                "bypasses_shield",
                "bypasses_wolf_armor",
                "can_break_armor_stand",
                "damages_helmet",
                "ignites_armor_stands",
                "is_drowning",
                "is_explosion",
                "is_fall",
                "is_fire",
                "is_freezing",
                "is_lightning",
                "is_player_attack",
                "is_projectile",
                "mace_smash",
                "no_anger",
                "no_impact",
                "no_knockback",
                "panic_causes",
                "panic_environmental_causes",
                "witch_resistant_to",
                "wither_immune_to"
              ]
            }
          }
        ]
      },
      "aliases": [
        "damage_resistance",
        "resistant"
      ]
    },
    "damage_type": {
      "key": "damage_type",
      "from": 12111,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "dmg_type"
      ]
    },
    "debug_stick_state": {
      "key": "debug_stick_state",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "map",
        "keyType": "BLOCK",
        "value": {
          "kind": "text"
        }
      },
      "aliases": [
        "debug_stick",
        "debug"
      ]
    },
    "death_protection": {
      "key": "death_protection",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "object",
          "fields": [
            {
              "key": "type",
              "required": true,
              "descriptor": {
                "kind": "enum",
                "options": []
              }
            },
            {
              "key": "effects",
              "required": false,
              "descriptor": {
                "kind": "text"
              }
            },
            {
              "key": "probability",
              "required": false,
              "descriptor": {
                "kind": "number",
                "numberType": "float"
              },
              "percentage": true
            },
            {
              "key": "sound",
              "required": false,
              "descriptor": {
                "kind": "union",
                "options": [
                  {
                    "kind": "text"
                  },
                  {
                    "kind": "object",
                    "fields": [
                      {
                        "key": "sound_id",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      },
                      {
                        "key": "range",
                        "required": false,
                        "descriptor": {
                          "kind": "number",
                          "numberType": "float"
                        }
                      }
                    ]
                  }
                ]
              },
              "optional": true
            },
            {
              "key": "diameter",
              "required": false,
              "descriptor": {
                "kind": "number",
                "numberType": "float"
              },
              "optional": true
            }
          ]
        }
      },
      "aliases": [
        "keep_inventory",
        "death_keep"
      ]
    },
    "dyed_color": {
      "key": "dyed_color",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "union",
        "options": [
          {
            "kind": "number",
            "numberType": "int"
          },
          {
            "kind": "list",
            "item": {
              "kind": "number",
              "numberType": "float"
            }
          }
        ]
      },
      "aliases": [
        "dye",
        "dye_color"
      ]
    },
    "enchantable": {
      "key": "enchantable",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "value",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          }
        ]
      },
      "aliases": [
        "enchantable_item",
        "can_enchant"
      ]
    },
    "enchantment_glint_override": {
      "key": "enchantment_glint_override",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "boolean"
      },
      "aliases": [
        "glint_override",
        "glint"
      ]
    },
    "enchantments": {
      "key": "enchantments",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "map",
        "keyOptions": [
          "sweeping_edge",
          "aqua_affinity",
          "depth_strider",
          "respiration",
          "lure",
          "fire_aspect",
          "looting",
          "channeling",
          "luck_of_the_sea",
          "smite",
          "feather_falling",
          "efficiency",
          "impaling",
          "thorns",
          "flame",
          "bane_of_arthropods",
          "fortune",
          "punch",
          "quick_charge",
          "multishot",
          "piercing",
          "riptide",
          "infinity",
          "loyalty",
          "binding_curse",
          "vanishing_curse",
          "protection",
          "blast_protection",
          "fire_protection",
          "projectile_protection",
          "power",
          "mending",
          "knockback",
          "frost_walker",
          "unbreaking",
          "silk_touch",
          "sharpness",
          "soul_speed",
          "swift_sneak",
          "breach",
          "density",
          "wind_burst",
          "(VER:>=12111)lunge"
        ],
        "value": {
          "kind": "number",
          "numberType": "int"
        }
      },
      "aliases": [
        "enchants",
        "enchant"
      ]
    },
    "entity_data": {
      "key": "entity_data",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "id",
            "required": false,
            "descriptor": {
              "kind": "enum",
              "options": [
                "creeper"
              ]
            }
          },
          {
            "key": "*",
            "descriptor": {
              "kind": "any"
            }
          }
        ]
      },
      "aliases": [
        "entity_nbt",
        "entity_custom_data"
      ]
    },
    "equippable": {
      "key": "equippable",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "allowed_entities",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "enum",
                "options": [
                  "creeper"
                ]
              }
            }
          },
          {
            "key": "asset_id",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "min": 12104
            }
          },
          {
            "key": "asset_id",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "max": 12103
            }
          },
          {
            "key": "camera_overlay",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "min": 12102
            }
          },
          {
            "key": "can_be_sheared",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "min": 12106
            }
          },
          {
            "key": "damage_on_hurt",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "min": 12102
            }
          },
          {
            "key": "equip_on_interact",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "minExclusive": 12105
            }
          },
          {
            "key": "equip_sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "dispensable",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "shearing_sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            },
            "version": {
              "min": 12106
            }
          },
          {
            "key": "slot",
            "required": true,
            "descriptor": {
              "kind": "enum",
              "options": [
                "any",
                "hand",
                "mainhand",
                "offhand",
                "armor",
                "head",
                "chest",
                "legs",
                "feet",
                "body"
              ]
            }
          },
          {
            "key": "swappable",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "min": 12102
            }
          }
        ]
      },
      "aliases": [
        "equipable",
        "can_equip"
      ]
    },
    "firework_explosion": {
      "key": "firework_explosion",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "colors",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "number",
                "numberType": "int"
              }
            }
          },
          {
            "key": "fade_colors",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "number",
                "numberType": "int"
              }
            }
          },
          {
            "key": "has_trail",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "has_twinkle",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "shape",
            "required": true,
            "descriptor": {
              "kind": "enum",
              "options": [
                "small_ball",
                "large_ball",
                "star",
                "creeper",
                "burst"
              ]
            }
          }
        ]
      },
      "aliases": [
        "firework_effect",
        "firework_star"
      ]
    },
    "fireworks": {
      "key": "fireworks",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "flight_duration",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "byte"
            }
          },
          {
            "key": "explosions",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "object",
                "fields": [
                  {
                    "key": "colors",
                    "required": false,
                    "descriptor": {
                      "kind": "list",
                      "item": {
                        "kind": "number",
                        "numberType": "int"
                      }
                    }
                  },
                  {
                    "key": "fade_colors",
                    "required": false,
                    "descriptor": {
                      "kind": "list",
                      "item": {
                        "kind": "number",
                        "numberType": "int"
                      }
                    }
                  },
                  {
                    "key": "has_trail",
                    "required": false,
                    "descriptor": {
                      "kind": "boolean"
                    }
                  },
                  {
                    "key": "has_twinkle",
                    "required": false,
                    "descriptor": {
                      "kind": "boolean"
                    }
                  },
                  {
                    "key": "shape",
                    "required": true,
                    "descriptor": {
                      "kind": "enum",
                      "options": [
                        "small_ball",
                        "large_ball",
                        "star",
                        "creeper",
                        "burst"
                      ]
                    }
                  }
                ]
              }
            }
          }
        ]
      },
      "aliases": [
        "firework",
        "firework_rocket"
      ]
    },
    "food": {
      "key": "food",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "can_always_eat",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "nutrition",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          },
          {
            "key": "saturation",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            }
          },
          {
            "key": "using_converts_to",
            "required": false,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "id",
                  "required": false,
                  "descriptor": {
                    "kind": "text"
                  }
                },
                {
                  "key": "components",
                  "required": false,
                  "descriptor": {
                    "kind": "map",
                    "value": {
                      "kind": "any"
                    }
                  }
                },
                {
                  "key": "count",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "int"
                  }
                }
              ]
            },
            "version": {
              "min": 12100,
              "max": 12101
            }
          },
          {
            "key": "effects",
            "required": false,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "effect",
                  "required": false,
                  "descriptor": {
                    "kind": "object",
                    "fields": [
                      {
                        "key": "id",
                        "required": true,
                        "descriptor": {
                          "kind": "text"
                        }
                      },
                      {
                        "key": "ambient",
                        "required": false,
                        "descriptor": {
                          "kind": "boolean"
                        }
                      },
                      {
                        "key": "amplifier",
                        "required": false,
                        "descriptor": {
                          "kind": "number",
                          "numberType": "byte"
                        }
                      },
                      {
                        "key": "duration",
                        "required": false,
                        "descriptor": {
                          "kind": "number",
                          "numberType": "int"
                        }
                      },
                      {
                        "key": "show_icon",
                        "required": false,
                        "descriptor": {
                          "kind": "boolean"
                        }
                      },
                      {
                        "key": "show_particles",
                        "required": false,
                        "descriptor": {
                          "kind": "boolean"
                        }
                      }
                    ]
                  }
                },
                {
                  "key": "probability",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  },
                  "percentage": true
                }
              ]
            },
            "version": {
              "expression": "<=12001,LIST"
            }
          }
        ]
      },
      "aliases": [
        "food_properties",
        "edible"
      ]
    },
    "glider": {
      "key": "glider",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "marker"
      },
      "aliases": [
        "glider_item",
        "elytra"
      ]
    },
    "instrument": {
      "key": "instrument",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "description",
            "required": true,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "sound_event",
            "required": true,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "range",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            }
          },
          {
            "key": "use_duration",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          }
        ]
      },
      "aliases": [
        "music_instrument"
      ]
    },
    "intangible_projectile": {
      "key": "intangible_projectile",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "marker"
      },
      "aliases": [
        "intangible",
        "no_collision_projectile"
      ]
    },
    "item_model": {
      "key": "item_model",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "item_render",
        "render"
      ]
    },
    "item_name": {
      "key": "item_name",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "item_id",
        "item_type"
      ]
    },
    "jukebox_playable": {
      "key": "jukebox_playable",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "jukebox",
        "playable"
      ]
    },
    "kinetic_weapon": {
      "key": "kinetic_weapon",
      "from": 12111,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "delay_ticks",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            },
            "positive": true
          },
          {
            "key": "forward_movement",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            }
          },
          {
            "key": "damage_multiplier",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            }
          },
          {
            "key": "sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "hit_sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "dismount_conditions",
            "required": true,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "max_duration_ticks",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "int"
                  }
                },
                {
                  "key": "min_speed",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                },
                {
                  "key": "min_relative_speed",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                }
              ]
            }
          },
          {
            "key": "knockback_conditions",
            "required": true,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "max_duration_ticks",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "int"
                  }
                },
                {
                  "key": "min_speed",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                },
                {
                  "key": "min_relative_speed",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                }
              ]
            }
          },
          {
            "key": "damage_conditions",
            "required": true,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "max_duration_ticks",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "int"
                  }
                },
                {
                  "key": "min_speed",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                },
                {
                  "key": "min_relative_speed",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "float"
                  }
                }
              ]
            }
          },
          {
            "key": "contact_cooldown_ticks",
            "descriptor": {
              "kind": "number",
              "numberType": "int",
              "min": 0
            },
            "required": false
          }
        ]
      },
      "aliases": [
        "kinetic",
        "momentum"
      ]
    },
    "lock": {
      "key": "lock",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "marker"
      },
      "aliases": [
        "locking",
        "item_lock"
      ]
    },
    "lodestone_tracker": {
      "key": "lodestone_tracker",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "dimension",
            "required": true,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "pos",
            "required": true,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "number",
                "numberType": "int"
              }
            }
          },
          {
            "key": "tracked",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          }
        ]
      },
      "aliases": [
        "lodestone",
        "compass_tracker"
      ]
    },
    "lore": {
      "key": "lore",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "text"
        }
      },
      "aliases": [
        "description",
        "lore_text",
        "tooltip"
      ]
    },
    "map_color": {
      "key": "map_color",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int"
      },
      "aliases": [
        "map_tint"
      ],
      "removedFrom": "26.3"
    },
    "map_decorations": {
      "key": "map_decorations",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "map",
        "value": {
          "kind": "object",
          "fields": [
            {
              "key": "rotation",
              "required": true,
              "descriptor": {
                "kind": "number",
                "numberType": "float"
              }
            },
            {
              "key": "type",
              "required": true,
              "descriptor": {
                "kind": "text"
              }
            },
            {
              "key": "x",
              "required": true,
              "descriptor": {
                "kind": "number",
                "numberType": "double"
              }
            },
            {
              "key": "z",
              "required": true,
              "descriptor": {
                "kind": "number",
                "numberType": "double"
              }
            }
          ]
        }
      },
      "aliases": [
        "map_marks",
        "map_markers"
      ]
    },
    "map_id": {
      "key": "map_id",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int"
      },
      "aliases": []
    },
    "max_damage": {
      "key": "max_damage",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int"
      },
      "aliases": [
        "max_durability",
        "durability_max"
      ]
    },
    "max_stack_size": {
      "key": "max_stack_size",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int",
        "min": 1,
        "max": 99
      },
      "aliases": [
        "stack_size",
        "stack"
      ]
    },
    "minimum_attack_charge": {
      "key": "minimum_attack_charge",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "float",
        "min": 0,
        "max": 1
      },
      "aliases": [
        "attack_charge",
        "min_charge"
      ]
    },
    "note_block_sound": {
      "key": "note_block_sound",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "note_sound",
        "note_instrument"
      ]
    },
    "ominous_bottle_amplifier": {
      "key": "ominous_bottle_amplifier",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int"
      },
      "aliases": [
        "bad_omen",
        "omen"
      ]
    },
    "piercing_weapon": {
      "key": "piercing_weapon",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "hit_sound",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "sound_id",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "range",
                      "required": false,
                      "descriptor": {
                        "kind": "number",
                        "numberType": "float"
                      }
                    }
                  ]
                }
              ]
            }
          },
          {
            "key": "deals_knockback",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "dismounts",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          }
        ]
      },
      "aliases": [
        "piercing",
        "penetrate"
      ]
    },
    "pot_decorations": {
      "key": "pot_decorations",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "union",
        "options": [
          {
            "kind": "object",
            "fields": [
              {
                "key": "back",
                "descriptor": {
                  "kind": "union",
                  "options": [
                    {
                      "kind": "text"
                    },
                    {
                      "kind": "object",
                      "fields": [
                        {
                          "key": "id",
                          "descriptor": {
                            "kind": "text"
                          },
                          "required": true
                        },
                        {
                          "key": "count",
                          "descriptor": {
                            "kind": "number",
                            "numberType": "int",
                            "min": 1
                          },
                          "required": false
                        },
                        {
                          "key": "components",
                          "descriptor": {
                            "kind": "map",
                            "value": {
                              "kind": "any"
                            }
                          },
                          "required": false
                        }
                      ]
                    }
                  ]
                },
                "required": false
              },
              {
                "key": "left",
                "descriptor": {
                  "kind": "union",
                  "options": [
                    {
                      "kind": "text"
                    },
                    {
                      "kind": "object",
                      "fields": [
                        {
                          "key": "id",
                          "descriptor": {
                            "kind": "text"
                          },
                          "required": true
                        },
                        {
                          "key": "count",
                          "descriptor": {
                            "kind": "number",
                            "numberType": "int",
                            "min": 1
                          },
                          "required": false
                        },
                        {
                          "key": "components",
                          "descriptor": {
                            "kind": "map",
                            "value": {
                              "kind": "any"
                            }
                          },
                          "required": false
                        }
                      ]
                    }
                  ]
                },
                "required": false
              },
              {
                "key": "right",
                "descriptor": {
                  "kind": "union",
                  "options": [
                    {
                      "kind": "text"
                    },
                    {
                      "kind": "object",
                      "fields": [
                        {
                          "key": "id",
                          "descriptor": {
                            "kind": "text"
                          },
                          "required": true
                        },
                        {
                          "key": "count",
                          "descriptor": {
                            "kind": "number",
                            "numberType": "int",
                            "min": 1
                          },
                          "required": false
                        },
                        {
                          "key": "components",
                          "descriptor": {
                            "kind": "map",
                            "value": {
                              "kind": "any"
                            }
                          },
                          "required": false
                        }
                      ]
                    }
                  ]
                },
                "required": false
              },
              {
                "key": "front",
                "descriptor": {
                  "kind": "union",
                  "options": [
                    {
                      "kind": "text"
                    },
                    {
                      "kind": "object",
                      "fields": [
                        {
                          "key": "id",
                          "descriptor": {
                            "kind": "text"
                          },
                          "required": true
                        },
                        {
                          "key": "count",
                          "descriptor": {
                            "kind": "number",
                            "numberType": "int",
                            "min": 1
                          },
                          "required": false
                        },
                        {
                          "key": "components",
                          "descriptor": {
                            "kind": "map",
                            "value": {
                              "kind": "any"
                            }
                          },
                          "required": false
                        }
                      ]
                    }
                  ]
                },
                "required": false
              }
            ]
          },
          {
            "kind": "list",
            "item": {
              "kind": "text"
            }
          }
        ]
      },
      "aliases": [
        "flower_pot",
        "pot_plants"
      ],
      "changed": "26.3"
    },
    "potion_contents": {
      "key": "potion_contents",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "custom_color",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          },
          {
            "key": "custom_effects",
            "required": false,
            "descriptor": {
              "kind": "object",
              "fields": [
                {
                  "key": "id",
                  "required": true,
                  "descriptor": {
                    "kind": "text"
                  }
                },
                {
                  "key": "ambient",
                  "required": false,
                  "descriptor": {
                    "kind": "boolean"
                  }
                },
                {
                  "key": "amplifier",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "byte"
                  }
                },
                {
                  "key": "duration",
                  "required": false,
                  "descriptor": {
                    "kind": "number",
                    "numberType": "int"
                  }
                },
                {
                  "key": "show_icon",
                  "required": false,
                  "descriptor": {
                    "kind": "boolean"
                  }
                },
                {
                  "key": "show_particles",
                  "required": false,
                  "descriptor": {
                    "kind": "boolean"
                  }
                }
              ]
            }
          },
          {
            "key": "custom_name",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "min": 12102
            }
          },
          {
            "key": "potion",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          }
        ]
      },
      "aliases": [
        "potion",
        "potion_effects"
      ]
    },
    "potion_duration_scale": {
      "key": "potion_duration_scale",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "float"
      },
      "aliases": [
        "potion_duration",
        "duration_scale"
      ]
    },
    "profile": {
      "key": "profile",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "id",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "name",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "properties",
            "required": false,
            "descriptor": {
              "kind": "any"
            }
          },
          {
            "key": "cape",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "elytra",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "model",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "texture",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          }
        ]
      },
      "aliases": [
        "player_profile",
        "skull_owner"
      ]
    },
    "provides_banner_patterns": {
      "key": "provides_banner_patterns",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "enum",
        "options": [
          "stripe_center"
        ]
      },
      "aliases": [
        "banner_pattern_provider",
        "pattern_provider"
      ]
    },
    "provides_trim_material": {
      "key": "provides_trim_material",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "asset_name",
            "required": true,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "description",
            "required": true,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "override_armor_assets",
            "required": false,
            "descriptor": {
              "kind": "map",
              "keyType": "STRING",
              "value": {
                "kind": "text"
              }
            }
          }
        ]
      },
      "aliases": [
        "trim_material",
        "armor_trim"
      ]
    },
    "rarity": {
      "key": "rarity",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "enum",
        "options": [
          "common",
          "uncommon",
          "rare",
          "epic"
        ]
      },
      "aliases": [
        "item_rarity",
        "quality"
      ]
    },
    "recipes": {
      "key": "recipes",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "text"
        }
      },
      "aliases": [
        "recipe",
        "crafting"
      ]
    },
    "repairable": {
      "key": "repairable",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "items",
            "required": true,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              }
            }
          }
        ]
      },
      "aliases": [
        "repairable_item",
        "can_repair"
      ]
    },
    "repair_cost": {
      "key": "repair_cost",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "number",
        "numberType": "int"
      },
      "aliases": [
        "anvil_cost",
        "repair_xp"
      ]
    },
    "stored_enchantments": {
      "key": "stored_enchantments",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "map",
        "keyOptions": [
          "sweeping_edge",
          "aqua_affinity",
          "depth_strider",
          "respiration",
          "lure",
          "fire_aspect",
          "looting",
          "channeling",
          "luck_of_the_sea",
          "smite",
          "feather_falling",
          "efficiency",
          "impaling",
          "thorns",
          "flame",
          "bane_of_arthropods",
          "fortune",
          "punch",
          "quick_charge",
          "multishot",
          "piercing",
          "riptide",
          "infinity",
          "loyalty",
          "binding_curse",
          "vanishing_curse",
          "protection",
          "blast_protection",
          "fire_protection",
          "projectile_protection",
          "power",
          "mending",
          "knockback",
          "frost_walker",
          "unbreaking",
          "silk_touch",
          "sharpness",
          "soul_speed",
          "swift_sneak",
          "breach",
          "density",
          "wind_burst",
          "(VER:>=12111)lunge"
        ],
        "value": {
          "kind": "number",
          "numberType": "int"
        }
      },
      "aliases": [
        "stored_enchants",
        "book_enchants"
      ]
    },
    "suspicious_stew_effects": {
      "key": "suspicious_stew_effects",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "list",
        "item": {
          "kind": "object",
          "fields": [
            {
              "key": "duration",
              "required": false,
              "descriptor": {
                "kind": "number",
                "numberType": "int"
              }
            },
            {
              "key": "id",
              "required": true,
              "descriptor": {
                "kind": "text"
              }
            }
          ]
        }
      },
      "aliases": [
        "stew_effects",
        "suspicious_effects"
      ]
    },
    "swing_animation": {
      "key": "swing_animation",
      "from": 12111,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "type",
            "required": false,
            "descriptor": {
              "kind": "enum",
              "options": [
                "none",
                "whack",
                "slab"
              ]
            }
          },
          {
            "key": "id",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          }
        ]
      },
      "aliases": [
        "swing",
        "swing_speed"
      ],
      "renamedTo": "attack_animation",
      "removedFrom": "26.3"
    },
    "tool": {
      "key": "tool",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "can_destroy_blocks_in_creative",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "minExclusive": 12105
            }
          },
          {
            "key": "damage_per_block",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            },
            "positive": true
          },
          {
            "key": "default_mining_speed",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "positive": true
          },
          {
            "key": "rules",
            "required": true,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "object",
                "fields": [
                  {
                    "key": "blocks",
                    "required": true,
                    "descriptor": {
                      "kind": "list",
                      "item": {
                        "kind": "text"
                      }
                    }
                  },
                  {
                    "key": "correct_for_drops",
                    "required": false,
                    "descriptor": {
                      "kind": "boolean"
                    }
                  },
                  {
                    "key": "speed",
                    "required": false,
                    "descriptor": {
                      "kind": "number",
                      "numberType": "float"
                    }
                  }
                ]
              }
            }
          }
        ]
      },
      "aliases": [
        "tool_properties",
        "tool_type"
      ]
    },
    "tooltip_display": {
      "key": "tooltip_display",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "hide_tooltip",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "hidden_components",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              }
            }
          }
        ]
      },
      "aliases": [
        "tooltip_show",
        "show_tooltip"
      ]
    },
    "tooltip_style": {
      "key": "tooltip_style",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "text"
      },
      "aliases": [
        "tooltip_format",
        "tooltip_design"
      ]
    },
    "trim": {
      "key": "trim",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "material",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "asset_name",
                      "required": true,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "description",
                      "required": true,
                      "descriptor": {
                        "kind": "list",
                        "item": {
                          "kind": "text"
                        }
                      }
                    },
                    {
                      "key": "override_armor_assets",
                      "required": false,
                      "descriptor": {
                        "kind": "map",
                        "value": {
                          "kind": "text"
                        }
                      }
                    }
                  ]
                },
                {
                  "kind": "text"
                }
              ]
            }
          },
          {
            "key": "pattern",
            "required": false,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "asset_id",
                      "required": true,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "decal",
                      "required": false,
                      "descriptor": {
                        "kind": "boolean"
                      }
                    },
                    {
                      "key": "description",
                      "required": true,
                      "descriptor": {
                        "kind": "text"
                      }
                    }
                  ]
                }
              ]
            }
          }
        ]
      },
      "aliases": [
        "armor_trim_pattern",
        "trim_pattern"
      ]
    },
    "unbreakable": {
      "key": "unbreakable",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "show_in_tooltip",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "maxExclusive": 12104
            }
          }
        ]
      },
      "aliases": [
        "indestructible",
        "unbreak"
      ]
    },
    "use_cooldown": {
      "key": "use_cooldown",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "cooldown_group",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "min": 12102
            }
          },
          {
            "key": "cooldownGroup",
            "required": false,
            "descriptor": {
              "kind": "text"
            },
            "version": {
              "max": 12101
            }
          },
          {
            "key": "seconds",
            "required": true,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "positive": true
          }
        ]
      },
      "aliases": [
        "cooldown",
        "item_cooldown"
      ]
    },
    "use_effects": {
      "key": "use_effects",
      "from": 12111,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "can_sprint",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "speed_multiplier",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "percentage": true
          }
        ]
      },
      "aliases": [
        "use_effect",
        "item_effects"
      ]
    },
    "use_remainder": {
      "key": "use_remainder",
      "from": 12100,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "id",
            "required": false,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "components",
            "required": false,
            "descriptor": {
              "kind": "map",
              "value": {
                "kind": "any"
              }
            }
          },
          {
            "key": "count",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          }
        ]
      },
      "aliases": [
        "remainder",
        "leftover"
      ]
    },
    "weapon": {
      "key": "weapon",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "disable_blocking_for_seconds",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "float"
            },
            "version": {
              "expression": ">=12105,POSITIVE"
            }
          },
          {
            "key": "can_disable_blocking",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            },
            "version": {
              "maxExclusive": 12105
            }
          },
          {
            "key": "item_damage_per_attack",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            },
            "positive": true
          }
        ]
      },
      "aliases": [
        "weapon_properties",
        "weapon_type"
      ]
    },
    "writable_book_content": {
      "key": "writable_book_content",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "pages",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "union",
                "options": [
                  {
                    "kind": "text"
                  },
                  {
                    "kind": "object",
                    "fields": [
                      {
                        "key": "filtered",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      },
                      {
                        "key": "raw",
                        "required": true,
                        "descriptor": {
                          "kind": "text"
                        }
                      }
                    ]
                  }
                ]
              }
            }
          }
        ]
      },
      "aliases": [
        "writable_book",
        "book_editable"
      ]
    },
    "written_book_content": {
      "key": "written_book_content",
      "from": 12005,
      "unstable": true,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "author",
            "required": true,
            "descriptor": {
              "kind": "text"
            }
          },
          {
            "key": "generation",
            "required": false,
            "descriptor": {
              "kind": "number",
              "numberType": "int"
            }
          },
          {
            "key": "pages",
            "required": false,
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "union",
                "options": [
                  {
                    "kind": "text"
                  },
                  {
                    "kind": "object",
                    "fields": [
                      {
                        "key": "filtered",
                        "required": false,
                        "descriptor": {
                          "kind": "text"
                        }
                      },
                      {
                        "key": "raw",
                        "required": true,
                        "descriptor": {
                          "kind": "text"
                        }
                      }
                    ]
                  }
                ]
              }
            }
          },
          {
            "key": "resolved",
            "required": false,
            "descriptor": {
              "kind": "boolean"
            }
          },
          {
            "key": "title",
            "required": true,
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "object",
                  "fields": [
                    {
                      "key": "filtered",
                      "required": false,
                      "descriptor": {
                        "kind": "text"
                      }
                    },
                    {
                      "key": "raw",
                      "required": true,
                      "descriptor": {
                        "kind": "text"
                      }
                    }
                  ]
                }
              ]
            }
          }
        ]
      },
      "aliases": [
        "written_book",
        "book_text"
      ]
    },
    "attack_range": {
      "key": "attack_range",
      "from": 12111,
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "min_reach",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 64
            },
            "required": false
          },
          {
            "key": "max_reach",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 64
            },
            "required": false
          },
          {
            "key": "min_creative_reach",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 64
            },
            "required": false
          },
          {
            "key": "max_creative_reach",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 64
            },
            "required": false
          },
          {
            "key": "hitbox_margin",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 1
            },
            "required": false
          },
          {
            "key": "mob_factor",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 2
            },
            "required": false
          }
        ]
      },
      "wiki": true,
      "changed": "1.21.11"
    },
    "attack_animation": {
      "key": "attack_animation",
      "from": 12111,
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "type",
            "descriptor": {
              "kind": "enum",
              "options": [
                "whack",
                "stab",
                "none"
              ]
            },
            "required": false
          },
          {
            "key": "duration",
            "descriptor": {
              "kind": "number",
              "numberType": "int",
              "min": 0
            },
            "required": false
          }
        ]
      },
      "wiki": true,
      "changed": "26.3"
    },
    "interact_animation": {
      "key": "interact_animation",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "type",
            "descriptor": {
              "kind": "enum",
              "options": [
                "whack",
                "stab",
                "none"
              ]
            },
            "required": false
          },
          {
            "key": "duration",
            "descriptor": {
              "kind": "number",
              "numberType": "int",
              "min": 0
            },
            "required": false
          }
        ]
      },
      "wiki": true
    },
    "block_transformer": {
      "key": "block_transformer",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true
    },
    "brewing_fuel": {
      "key": "brewing_fuel",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "uses",
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "number",
                  "numberType": "int"
                },
                {
                  "kind": "text"
                }
              ]
            },
            "required": true
          },
          {
            "key": "speed_multiplier",
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "number",
                  "numberType": "double"
                },
                {
                  "kind": "text"
                }
              ]
            },
            "required": true
          }
        ]
      },
      "wiki": true
    },
    "compostable": {
      "key": "compostable",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "layers",
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "number",
                  "numberType": "int",
                  "min": 1
                },
                {
                  "kind": "text"
                }
              ]
            },
            "required": true
          }
        ]
      },
      "wiki": true
    },
    "cooking_fuel": {
      "key": "cooking_fuel",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "burn_time",
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "number",
                  "numberType": "int"
                },
                {
                  "kind": "text"
                }
              ]
            },
            "required": true
          },
          {
            "key": "speed_multiplier",
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "number",
                  "numberType": "double"
                },
                {
                  "kind": "text"
                }
              ]
            },
            "required": true
          }
        ]
      },
      "wiki": true
    },
    "cushion/color": {
      "key": "cushion/color",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true
    },
    "dye": {
      "key": "dye",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true
    },
    "mob_visibility": {
      "key": "mob_visibility",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "targeting_entity_types",
            "descriptor": {
              "kind": "union",
              "options": [
                {
                  "kind": "text"
                },
                {
                  "kind": "list",
                  "item": {
                    "kind": "text"
                  }
                }
              ]
            },
            "required": false
          },
          {
            "key": "visibility",
            "descriptor": {
              "kind": "number",
              "numberType": "double",
              "min": 0,
              "max": 10
            },
            "required": true
          }
        ]
      },
      "wiki": true
    },
    "provides_pottery_pattern": {
      "key": "provides_pottery_pattern",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true
    },
    "sign_text_back": {
      "key": "sign_text_back",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "messages",
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              },
              "fixedLength": 4
            },
            "required": true
          },
          {
            "key": "filtered_messages",
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              },
              "fixedLength": 4
            },
            "required": false
          },
          {
            "key": "color",
            "descriptor": {
              "kind": "enum",
              "options": [
                "black",
                "blue",
                "dark_blue",
                "dark_gray",
                "dark_green",
                "dark_purple",
                "dark_red",
                "gold",
                "gray",
                "green",
                "light_purple",
                "red",
                "white",
                "yellow"
              ]
            },
            "required": false
          },
          {
            "key": "has_glowing_text",
            "descriptor": {
              "kind": "boolean"
            },
            "required": false
          }
        ]
      },
      "wiki": true
    },
    "sign_text_front": {
      "key": "sign_text_front",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "messages",
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              },
              "fixedLength": 4
            },
            "required": true
          },
          {
            "key": "filtered_messages",
            "descriptor": {
              "kind": "list",
              "item": {
                "kind": "text"
              },
              "fixedLength": 4
            },
            "required": false
          },
          {
            "key": "color",
            "descriptor": {
              "kind": "enum",
              "options": [
                "black",
                "blue",
                "dark_blue",
                "dark_gray",
                "dark_green",
                "dark_purple",
                "dark_red",
                "gold",
                "gray",
                "green",
                "light_purple",
                "red",
                "white",
                "yellow"
              ]
            },
            "required": false
          },
          {
            "key": "has_glowing_text",
            "descriptor": {
              "kind": "boolean"
            },
            "required": false
          }
        ]
      },
      "wiki": true
    },
    "sulfur_cube_content": {
      "key": "sulfur_cube_content",
      "from": "26.2",
      "unstable": false,
      "descriptor": {
        "kind": "union",
        "options": [
          {
            "kind": "text"
          },
          {
            "kind": "object",
            "fields": [
              {
                "key": "id",
                "descriptor": {
                  "kind": "text"
                },
                "required": true
              },
              {
                "key": "count",
                "descriptor": {
                  "kind": "number",
                  "numberType": "int",
                  "min": 1
                },
                "required": false
              },
              {
                "key": "components",
                "descriptor": {
                  "kind": "map",
                  "value": {
                    "kind": "any"
                  }
                },
                "required": false
              }
            ]
          }
        ]
      },
      "wiki": true
    },
    "villager_food": {
      "key": "villager_food",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "object",
        "fields": [
          {
            "key": "nutrition",
            "descriptor": {
              "kind": "number",
              "numberType": "int",
              "min": 1
            },
            "required": true
          }
        ]
      },
      "wiki": true
    },
    "waxed": {
      "key": "waxed",
      "from": "26.3",
      "unstable": false,
      "descriptor": {
        "kind": "marker"
      },
      "wiki": true
    },
    "axolotl/variant": {
      "key": "axolotl/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "lucy",
          "wild",
          "gold",
          "cyan",
          "blue"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "cat/collar": {
      "key": "cat/collar",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "cat/sound_variant": {
      "key": "cat/sound_variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "cat/variant": {
      "key": "cat/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "chicken/sound_variant": {
      "key": "chicken/sound_variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "chicken/variant": {
      "key": "chicken/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "cow/sound_variant": {
      "key": "cow/sound_variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "cow/variant": {
      "key": "cow/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "fox/variant": {
      "key": "fox/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "red",
          "snow"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "frog/variant": {
      "key": "frog/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "horse/variant": {
      "key": "horse/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "creamy",
          "chestnut",
          "brown",
          "black",
          "gray",
          "dark_brown"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "llama/variant": {
      "key": "llama/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "creamy",
          "white",
          "brown",
          "gray"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "mooshroom/variant": {
      "key": "mooshroom/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "red",
          "brown"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "painting/variant": {
      "key": "painting/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "parrot/variant": {
      "key": "parrot/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "red_blue",
          "blue",
          "green",
          "yellow_blue",
          "gray"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "pig/sound_variant": {
      "key": "pig/sound_variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "pig/variant": {
      "key": "pig/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "rabbit/variant": {
      "key": "rabbit/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "brown",
          "white",
          "black",
          "white_splotched",
          "gold",
          "salt",
          "evil"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "salmon/size": {
      "key": "salmon/size",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "small",
          "medium",
          "large"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "sheep/color": {
      "key": "sheep/color",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "shulker/color": {
      "key": "shulker/color",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "tropical_fish/base_color": {
      "key": "tropical_fish/base_color",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "tropical_fish/pattern": {
      "key": "tropical_fish/pattern",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "kob",
          "sunstreak",
          "snooper",
          "dasher",
          "brinely",
          "spotty",
          "flopper",
          "stripey",
          "glitter",
          "blockfish",
          "betty",
          "clayfish"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "tropical_fish/pattern_color": {
      "key": "tropical_fish/pattern_color",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "villager/variant": {
      "key": "villager/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "desert",
          "jungle",
          "plains",
          "savanna",
          "snow",
          "swamp",
          "taiga"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "wolf/collar": {
      "key": "wolf/collar",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "enum",
        "options": [
          "white",
          "orange",
          "magenta",
          "light_blue",
          "yellow",
          "lime",
          "pink",
          "gray",
          "light_gray",
          "cyan",
          "purple",
          "blue",
          "brown",
          "green",
          "red",
          "black"
        ]
      },
      "wiki": true,
      "variant": true
    },
    "wolf/sound_variant": {
      "key": "wolf/sound_variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "wolf/variant": {
      "key": "wolf/variant",
      "from": 12105,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    },
    "zombie_nautilus/variant": {
      "key": "zombie_nautilus/variant",
      "from": 12111,
      "unstable": false,
      "descriptor": {
        "kind": "text"
      },
      "wiki": true,
      "variant": true
    }
  }
};})(typeof window!=="undefined"?window:globalThis);
